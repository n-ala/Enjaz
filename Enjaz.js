const http = require('http');
const fs = require('fs');
const path = require('path');

const db = {
    users: [
        { user_id: 'USR-1001', account_id: '10002001', name: 'Samer Azar', phone: '0563508740' },
        { user_id: 'USR-1002', account_id: '10002002', name: 'Sarah Mansour', phone: '0573766726' },
        { user_id: 'USR-1003', account_id: '10002003', name: 'Ahmad Hamdan', phone: '0573766726' }
    ],
    transfers: [
        {
            reference_number: 'TX-482910',
            account_id: '10002001',
            recipient_name: 'Ahmed Hassan',
            amount: 1500,
            currency: 'SAR',
            status: 'In Transit',
            estimated_delivery: '2026-12-20T18:00:00.000Z'
        },
        {
            reference_number: 'TX-482955',
            account_id: '10002001',
            recipient_name: 'Khalid Al-Harbi',
            amount: 800,
            currency: 'SAR',
            status: 'Completed',
            estimated_delivery: '2026-12-17T10:05:00.000Z'
        },
        {
            reference_number: 'TX-483002',
            account_id: '10002002',
            recipient_name: 'Noura Mansour',
            amount: 2200,
            currency: 'SAR',
            status: 'On Hold',
            reason: 'Recipient ID verification required',
            estimated_delivery: '2026-12-21T18:00:00.000Z'
        },
        {
    reference_number: 'TX-483017',
    account_id: '10002003',
    recipient_name: 'Fahad Al-Otaibi',
    amount: 950,
    currency: 'SAR',
    status: 'In Transit',
    reason: null,
    estimated_delivery: '2026-12-23T18:00:00.000Z'
},
        {
    reference_number: 'TX-483095',
    account_id: '10002003',
    recipient_name: 'Reem Al-Dosari',
    amount: 1800,
    currency: 'SAR',
    status: 'On Hold',
    reason: 'Recipient name mismatch',
    estimated_delivery: '2026-12-25T18:00:00.000Z'
}
    ],
    tickets: []
};

const FILES = {
    users: 'users.json',
    transfers: 'transfers.json',
    tickets: 'tickets.json'
};

function bootstrapDatabase() {
    const dataDir = path.join(__dirname, 'data');
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

    for (const [key, fileName] of Object.entries(FILES)) {
        const filePath = path.join(dataDir, fileName);
        if (fs.existsSync(filePath)) {
            db[key] = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        } else {
            fs.writeFileSync(filePath, JSON.stringify(db[key], null, 2), 'utf8');
        }
    }
}

bootstrapDatabase();

function saveToDisk(key) {
    const filePath = path.join(__dirname, 'data', FILES[key]);
    fs.writeFileSync(filePath, JSON.stringify(db[key], null, 2), 'utf8');
}

function getBody(req) {
    return new Promise((resolve, reject) => {
        let data = '';
        req.on('data', chunk => { data += chunk; });
        req.on('end', () => resolve(data ? JSON.parse(data) : {}));
        req.on('error', reject);
    });
}

function normalizePhone(phone) {
    return String(phone || '').replace(/[\s+]/g, '').replace(/^00/, '').trim();
}

const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname.toLowerCase().replace(/\/$/, '') || '/';
    const params = url.searchParams;

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');

    if (req.method === 'OPTIONS') {
        res.statusCode = 204;
        return res.end();
    }

    try {
        // 1. GET USER
        if (pathname === '/api/users' && req.method === 'GET') {
            const phone = params.get('phone');
            const userId = params.get('user_id');
            const accountId = params.get('account_id');

            if (!phone && !userId && !accountId) {
                res.statusCode = 400;
                return res.end(JSON.stringify({ error: 'Provide phone, user_id, or account_id.' }));
            }

            const user = accountId
                ? db.users.find(u => String(u.account_id).trim() === accountId.trim())
                : userId
                    ? db.users.find(u => u.user_id.toLowerCase() === userId.toLowerCase().trim())
                    : db.users.find(u => normalizePhone(u.phone) === normalizePhone(phone));

            if (!user) {
                res.statusCode = 404;
                return res.end(JSON.stringify({ error: 'User not found.' }));
            }
            return res.end(JSON.stringify(user));
        }

        // 2. LIST USER TRANSFERS
        if (pathname === '/api/transfers' && req.method === 'GET') {
            const accountId = params.get('account_id');
            if (!accountId) {
                res.statusCode = 400;
                return res.end(JSON.stringify({ error: 'Provide account_id.' }));
            }

            const list = db.transfers.filter(
                t => String(t.account_id).trim() === accountId.trim()
            );
            return res.end(JSON.stringify(list));
        }

        // 3. TRACK MONEY TRANSFER
        if (pathname === '/api/track_transfer' && req.method === 'GET') {
            const ref = params.get('reference_number');
            if (!ref) {
                res.statusCode = 400;
                return res.end(JSON.stringify({ error: 'Provide reference_number.' }));
            }

            const transfer = db.transfers.find(
                t => t.reference_number.toLowerCase() === ref.toLowerCase().trim()
            );

            if (!transfer) {
                res.statusCode = 404;
                return res.end(JSON.stringify({ error: 'Transfer not found.' }));
            }
            return res.end(JSON.stringify(transfer));
        }

       // 4. FILE COMPLAINT TICKET
        if (pathname === '/api/tickets/complaint' && req.method === 'POST') {
            const payload = await getBody(req);
            if (!payload.account_id || !payload.issue_type || !payload.description) {
                res.statusCode = 400;
                return res.end(JSON.stringify({
                    error: 'account_id, issue_type, and description are required.'
                }));
            }

            const ticketId = `TCK-${Math.floor(100000 + Math.random() * 900000)}`;
            const newTicket = {
                ticket_id: ticketId,
                account_id: String(payload.account_id).trim(),
                reference_number: payload.reference_number || null,
                issue_type: payload.issue_type,
                description: payload.description,
                priority: payload.priority || 'Medium',
                status: 'Open',
                created_at: new Date().toISOString()
            };

            db.tickets.push(newTicket);
            saveToDisk('tickets');

            res.statusCode = 201;
            return res.end(JSON.stringify({
                status: 'SUCCESS',
                ticket_id: ticketId,
                ticket: newTicket,
                message: 'Complaint ticket created successfully.'
            }));
        }
        
        // 5. GET COMPLAINT TICKET
        if (pathname === '/api/tickets' && req.method === 'GET') {
            const ticketId = params.get('ticket_id');
            const accountId = params.get('account_id');

            if (!ticketId && !accountId) {
                res.statusCode = 400;
                return res.end(JSON.stringify({ error: 'Provide ticket_id or account_id.' }));
            }

            if (ticketId) {
                const ticket = db.tickets.find(
                    t => t.ticket_id.toLowerCase() === ticketId.toLowerCase().trim()
                );
                if (!ticket) {
                    res.statusCode = 404;
                    return res.end(JSON.stringify({ error: 'Ticket not found.' }));
                }
                return res.end(JSON.stringify(ticket));
            }

            const filteredTickets = db.tickets.filter(
                t => String(t.account_id || '').trim() === accountId.trim()
            );

            return res.end(JSON.stringify(filteredTickets));
        }
    }catch (err) {
        res.statusCode = 500;
        return res.end(JSON.stringify({ error: err.message }));
    }
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`🚀 Running on http://localhost:${PORT}`));
