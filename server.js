const express = require('express');
const cors = require('cors');
const db = require('./db');
const nodemailer = require('nodemailer');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 5000;
const path = require('path');

// --- EMAIL SETUP ---
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER || 'your-email@gmail.com',
        pass: process.env.EMAIL_PASS || 'your-app-password'
    }
});

// --- SERVE FRONTEND ---
app.use(express.static(path.join(__dirname, '../frontend')));

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

// --- DASHBOARD API ---
app.get('/api/dashboard/stats', async (req, res) => {
    try {
        const total = await db.query('SELECT count(*) as count FROM rooms');
        const occupied = await db.query('SELECT count(*) as count FROM rooms WHERE status = "occupied"');
        const available = await db.query('SELECT count(*) as count FROM rooms WHERE status = "available"');
        const maintenance = await db.query('SELECT count(*) as count FROM rooms WHERE status = "maintenance"');
        const revenue = await db.query('SELECT sum(total_price) as total FROM room_bookings');
        
        res.json({
            total: total[0].count,
            occupied: occupied[0].count,
            available: available[0].count,
            maintenance: maintenance[0].count,
            revenue: revenue[0].total || 0,
            occupancy_rate: total[0].count > 0 ? Math.round((occupied[0].count / total[0].count) * 100) : 0
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- AUTH API ---
app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body;
    try {
        const rows = await db.query('SELECT * FROM users WHERE email = ? AND password = ?', [email, password]);
        if (rows.length > 0) {
            const user = rows[0];
            res.json({ success: true, user: { name: user.name, email: user.email, role: user.role }, message: 'Login successful' });
        } else {
            res.status(401).json({ success: false, message: 'Invalid credentials' });
        }
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/auth/register', async (req, res) => {
    const { name, email, password } = req.body;
    try {
        const result = await db.run(
            'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)',
            [name, email, password, 'customer']
        );
        res.json({ success: true, id: result.id, message: 'Registration successful' });
    } catch (err) {
        if (err.message.includes('UNIQUE constraint failed')) {
            res.status(400).json({ success: false, message: 'Email already exists' });
        } else {
            res.status(500).json({ error: err.message });
        }
    }
});

// --- ROOMS API ---
// --- USER SPECIFIC API ---
app.get('/api/user/bookings', async (req, res) => {
    const { email } = req.query;
    if (!email) return res.status(400).json({ error: 'Email required' });

    try {
        const roomBookings = await db.query(`
            SELECT b.*, r.room_number, r.type as room_type 
            FROM room_bookings b 
            JOIN rooms r ON b.room_id = r.id 
            WHERE b.guest_email = ?
        `, [email]);

        const tableBookings = await db.query('SELECT * FROM table_bookings WHERE email = ?', [email]);

        res.json({
            rooms: roomBookings,
            tables: tableBookings
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/rooms', async (req, res) => {
    try {
        const today = new Date().toISOString().split('T')[0];
        // Find all rooms currently marked 'occupied'
        const occupiedRooms = await db.query('SELECT id FROM rooms WHERE status = "occupied"');
        
        for (const room of occupiedRooms) {
            // Check if this room has an active booking today or in the future
            const activeBookings = await db.query(`
                SELECT id FROM room_bookings 
                WHERE room_id = ? AND check_out >= ? 
            `, [room.id, today]);
            
            // If no active bookings found, set it back to available
            if (activeBookings.length === 0) {
                await db.run('UPDATE rooms SET status = "available" WHERE id = ?', [room.id]);
            }
        }

        const rows = await db.query('SELECT * FROM rooms ORDER BY room_number ASC');
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- MENU API ---
app.get('/api/menu', async (req, res) => {
    try {
        const rows = await db.query('SELECT * FROM menu_items ORDER BY category ASC');
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/menu', async (req, res) => {
    const { name, price, category, description } = req.body;
    console.log(`[MENU] Adding dish: ${name}, Price: ${price}, Cat: ${category}`);
    
    if (!name || !price) {
        return res.status(400).json({ error: 'Name and price are required' });
    }

    try {
        const result = await db.run(
            'INSERT INTO menu_items (name, price, category, description, status) VALUES (?, ?, ?, ?, ?)',
            [name, price, category || 'Others', description || '', 'active']
        );
        res.json({ id: result.id, message: 'Dish added successfully' });
    } catch (err) {
        console.error('[MENU ERROR]', err);
        res.status(500).json({ error: 'Database error: ' + err.message });
    }
});

app.patch('/api/menu/:id', async (req, res) => {
    const { id } = req.params;
    const { status } = req.body;
    try {
        await db.run('UPDATE menu_items SET status = ? WHERE id = ?', [status, id]);
        res.json({ message: 'Dish updated successfully' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- BOOKINGS API ---
app.get('/api/bookings/recent', async (req, res) => {
    try {
        const rows = await db.query(`
            SELECT b.*, r.room_number, r.type as room_type 
            FROM room_bookings b 
            JOIN rooms r ON b.room_id = r.id 
            ORDER BY b.id DESC LIMIT 5
        `);
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/bookings/room', async (req, res) => {
    const { guest_name, guest_email, guest_phone, room_id, check_in, check_out, guests_count, total_price } = req.body;
    const booking_ref = 'LUX-' + Math.random().toString(36).substr(2, 8).toUpperCase();
    
    try {
        const result = await db.run(
            'INSERT INTO room_bookings (booking_ref, guest_name, guest_email, guest_phone, room_id, check_in, check_out, guests_count, total_price) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [booking_ref, guest_name, guest_email, guest_phone, room_id, check_in, check_out, guests_count, total_price]
        );
        
        await db.run('UPDATE rooms SET status = "occupied" WHERE id = ?', [room_id]);

        // Send Email Notification
        const mailOptions = {
            from: process.env.EMAIL_USER || 'your-email@gmail.com',
            to: guest_email,
            subject: 'Booking Confirmation - LUXSTAY HMS',
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; border: 1px solid #eee; padding: 20px;">
                    <h2 style="color: #d4a853;">Booking Confirmed!</h2>
                    <p>Dear ${guest_name},</p>
                    <p>Your stay at <strong>LUXSTAY HMS</strong> has been confirmed. Below are your booking details:</p>
                    <table style="width: 100%; border-collapse: collapse;">
                        <tr><td style="padding: 8px; border-bottom: 1px solid #eee;"><strong>Reference:</strong></td><td style="padding: 8px; border-bottom: 1px solid #eee;">${booking_ref}</td></tr>
                        <tr><td style="padding: 8px; border-bottom: 1px solid #eee;"><strong>Check-in:</strong></td><td style="padding: 8px; border-bottom: 1px solid #eee;">${check_in}</td></tr>
                        <tr><td style="padding: 8px; border-bottom: 1px solid #eee;"><strong>Check-out:</strong></td><td style="padding: 8px; border-bottom: 1px solid #eee;">${check_out}</td></tr>
                        <tr><td style="padding: 8px; border-bottom: 1px solid #eee;"><strong>Total Price:</strong></td><td style="padding: 8px; border-bottom: 1px solid #eee;">₹${total_price}</td></tr>
                    </table>
                    <p style="margin-top: 20px;">We look forward to welcoming you!</p>
                    <p>Best Regards,<br><strong>LUXSTAY Management Team</strong></p>
                </div>
            `
        };

        transporter.sendMail(mailOptions, (error, info) => {
            if (error) console.log('Email Error:', error);
            else console.log('Email sent: ' + info.response);
        });

        res.json({ id: result.id, booking_ref, message: 'Room booked successfully. Confirmation email sent.' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/bookings/room/all', async (req, res) => {
    try {
        const rows = await db.query('SELECT b.*, r.room_number FROM room_bookings b JOIN rooms r ON b.room_id = r.id ORDER BY b.id DESC');
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/customers', async (req, res) => {
    try {
        const rows = await db.query('SELECT DISTINCT guest_name, guest_email, guest_phone FROM room_bookings');
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/employees', async (req, res) => {
    try {
        const rows = await db.query('SELECT name, email, role, created_at FROM users');
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/billing', async (req, res) => {
    try {
        const rows = await db.query('SELECT * FROM payments ORDER BY id DESC');
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- PENDING BILLING API ---
app.get('/api/billing/pending', async (req, res) => {
    try {
        const today = new Date().toISOString().split('T')[0];
        
        // Pending Room Bookings (Check-out date has passed)
        const pendingRooms = await db.query(`
            SELECT b.*, r.room_number, r.type as room_type, r.price as room_price
            FROM room_bookings b
            JOIN rooms r ON b.room_id = r.id
            LEFT JOIN payments p ON p.booking_id = b.id AND p.booking_type = 'room'
            WHERE b.check_out < ? AND p.id IS NULL
        `, [today]);

        // Pending Table Bookings (Booking date has passed)
        const pendingTables = await db.query(`
            SELECT b.*
            FROM table_bookings b
            LEFT JOIN payments p ON p.booking_id = b.id AND p.booking_type = 'table'
            WHERE b.booking_date < ? AND p.id IS NULL
        `, [today]);

        res.json({
            rooms: pendingRooms,
            tables: pendingTables
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/billing/send-invoice', async (req, res) => {
    const { booking_type, booking_id } = req.body;
    
    try {
        let booking, amount, guest_name, guest_email, details;
        
        if (booking_type === 'room') {
            const rows = await db.query(`
                SELECT b.*, r.room_number, r.type as room_type 
                FROM room_bookings b 
                JOIN rooms r ON b.room_id = r.id 
                WHERE b.id = ?
            `, [booking_id]);
            if (rows.length === 0) return res.status(404).json({ error: 'Room booking not found' });
            
            booking = rows[0];
            amount = booking.total_price || 0;
            guest_name = booking.guest_name;
            guest_email = booking.guest_email;
            details = `Room ${booking.room_number} (${booking.room_type}) from ${booking.check_in} to ${booking.check_out}`;
        } else if (booking_type === 'table') {
            const rows = await db.query('SELECT * FROM table_bookings WHERE id = ?', [booking_id]);
            if (rows.length === 0) return res.status(404).json({ error: 'Table booking not found' });
            
            booking = rows[0];
            amount = 500; // Fixed rate for table reservation
            guest_name = booking.name;
            guest_email = booking.email;
            details = `Table reservation on ${booking.booking_date} at ${booking.booking_time}`;
        } else {
            return res.status(400).json({ error: 'Invalid booking type' });
        }

        const transaction_id = 'INV-' + Math.random().toString(36).substr(2, 9).toUpperCase();

        // Send Invoice Email
        const mailOptions = {
            from: process.env.EMAIL_USER || 'your-email@gmail.com',
            to: guest_email,
            subject: `Invoice for your stay at LUXSTAY - ${transaction_id}`,
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; border: 1px solid #d4a853; padding: 30px; border-radius: 10px;">
                    <div style="text-align: center; margin-bottom: 20px;">
                        <h1 style="color: #d4a853; margin: 0;">LUXSTAY</h1>
                        <p style="color: #666; font-size: 14px;">Premium Hotel Management System</p>
                    </div>
                    <hr style="border: 0; border-top: 1px solid #eee;">
                    <h2 style="color: #333;">Final Invoice</h2>
                    <p>Dear ${guest_name},</p>
                    <p>Thank you for choosing LuxStay. Your stay has concluded, and here is your final bill summary:</p>
                    
                    <div style="background: #fdfaf3; padding: 20px; border-radius: 8px; margin: 20px 0;">
                        <table style="width: 100%;">
                            <tr>
                                <td style="color: #666; padding: 5px 0;">Invoice ID:</td>
                                <td style="text-align: right; font-weight: bold;">${transaction_id}</td>
                            </tr>
                            <tr>
                                <td style="color: #666; padding: 5px 0;">Description:</td>
                                <td style="text-align: right;">${details}</td>
                            </tr>
                            <tr>
                                <td style="color: #666; padding: 5px 0; border-top: 1px solid #ddd; margin-top: 10px;"><strong>Total Amount:</strong></td>
                                <td style="text-align: right; border-top: 1px solid #ddd; padding-top: 10px;"><strong>₹${amount}</strong></td>
                            </tr>
                        </table>
                    </div>
                    
                    <p style="color: #666; font-size: 14px;">This is an automatically generated invoice. If you have any questions regarding your bill, please contact our support team.</p>
                    <div style="text-align: center; margin-top: 30px; color: #999; font-size: 12px;">
                        © 2024 LuxStay Bangalore. All rights reserved.
                    </div>
                </div>
            `
        };

        transporter.sendMail(mailOptions, async (error, info) => {
            if (error) {
                console.error('Email Delivery Failed:', error);
                // We still record the payment even if email fails, or we could handle it differently
            } else {
                console.log('Invoice sent: ' + info.response);
            }
        });

        // Record Payment
        await db.run(
            'INSERT INTO payments (booking_type, booking_id, amount, payment_method, transaction_id, status) VALUES (?, ?, ?, ?, ?, ?)',
            [booking_type, booking_id, amount, 'Auto-Billing', transaction_id, 'completed']
        );

        res.json({ success: true, message: 'Invoice generated and sent to customer.', transaction_id });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/restaurant/stats', async (req, res) => {
    try {
        const totalRows = await db.query('SELECT COUNT(*) as count FROM table_bookings');
        const today = new Date().toISOString().split('T')[0];
        const todayRows = await db.query('SELECT COUNT(*) as count FROM table_bookings WHERE booking_date = ?', [today]);
        
        res.json({
            total_bookings: totalRows[0].count,
            today_bookings: todayRows[0].count,
            capacity: 50,
            current_occupancy: Math.floor(Math.random() * 20) + 10 // Mock current occupancy
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/bookings/table', async (req, res) => {
    try {
        const rows = await db.query('SELECT * FROM table_bookings ORDER BY id DESC');
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/bookings/table', async (req, res) => {
    const { name, email, phone, date, time, adults, children, occasion, special_requests } = req.body;
    try {
        const result = await db.run(
            'INSERT INTO table_bookings (name, email, phone, booking_date, booking_time, adults, children, occasion, special_requests) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [name, email, phone, date, time, adults, children, occasion, special_requests]
        );
        res.json({ id: result.id, message: 'Table reserved successfully' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/bookings/venue', async (req, res) => {
    const { venue_name, name, email, phone, date, duration, type, guests } = req.body;
    try {
        const result = await db.run(
            'INSERT INTO venue_bookings (venue_name, organizer_name, organizer_email, organizer_phone, event_date, duration, event_type, expected_guests) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [venue_name, name, email, phone, date, duration, type, guests]
        );
        res.json({ id: result.id, message: 'Venue reserved successfully' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- PAYMENTS API ---
app.post('/api/payments', async (req, res) => {
    const { booking_type, booking_id, amount, method, transaction_id } = req.body;
    try {
        const result = await db.run(
            'INSERT INTO payments (booking_type, booking_id, amount, payment_method, transaction_id, status) VALUES (?, ?, ?, ?, ?, "completed")',
            [booking_type, booking_id, amount, method, transaction_id]
        );
        res.json({ id: result.id, message: 'Payment processed' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- FEEDBACK API ---
app.post('/api/feedback', async (req, res) => {
    const { guest_name, ratings, comments } = req.body;
    try {
        const result = await db.run(
            'INSERT INTO feedback (guest_name, rating_overall, rating_checkin, rating_cleanliness, rating_facilities, rating_staff, rating_food, comments) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [guest_name, ratings[0], ratings[1], ratings[2], ratings[3], ratings[4], ratings[5], comments]
        );
        res.json({ id: result.id, message: 'Feedback submitted' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- AI INSIGHTS API ---
app.get('/api/ai/insights', async (req, res) => {
    try {
        const rooms = await db.query('SELECT * FROM rooms');
        const roomBookings = await db.query('SELECT * FROM room_bookings WHERE status = "confirmed"');
        const tableBookings = await db.query('SELECT * FROM table_bookings');
        
        const totalRooms = rooms.length;
        const availableRooms = rooms.filter(r => r.status === 'available').length;
        const occupiedRooms = rooms.filter(r => r.status === 'occupied').length;
        
        let ai_message = "";
        if (occupiedRooms / totalRooms > 0.8) {
            ai_message = "High demand detected. AI recommends a 15% price surge for remaining rooms.";
        } else if (availableRooms / totalRooms > 0.5) {
            ai_message = "Low occupancy. AI suggests running a promotional discount campaign.";
        } else {
            ai_message = "Occupancy is stable. Current pricing strategy is optimal.";
        }

        // Calculate potential revenue (Automated Bill Calculation)
        let potentialRoomRevenue = 0;
        roomBookings.forEach(b => potentialRoomRevenue += (b.total_price || 0));

        let potentialTableRevenue = tableBookings.length * 500; // Assuming 500 per table reservation on average

        res.json({
            ai_recommendation: ai_message,
            available_rooms: availableRooms,
            occupied_rooms: occupiedRooms,
            total_rooms: totalRooms,
            calculated_room_revenue: potentialRoomRevenue,
            calculated_table_revenue: potentialTableRevenue,
            total_projected_revenue: potentialRoomRevenue + potentialTableRevenue,
            table_reservations_count: tableBookings.length
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- AI CHAT API (Customer Facing) ---
app.post('/api/ai/chat', async (req, res) => {
    const { message } = req.body;
    try {
        const msg = message.toLowerCase();
        let reply = "I'm StaySphere AI. How can I assist you with your booking today?";
        
        if (msg.includes("hello") || msg.includes("hi") || msg.includes("hey")) {
            reply = "Hello! Welcome to StaySphere. Are you looking for a room, or do you have a question about our amenities?";
        } else if (msg.includes("room") || msg.includes("book") || msg.includes("stay") || msg.includes("price")) {
            const rooms = await db.query('SELECT * FROM rooms WHERE status = "available" LIMIT 3');
            if (rooms.length > 0) {
                reply = "We have some great rooms available! For example, our " + rooms[0].type + " is just ₹" + rooms[0].price + " per night. You can book it right from the Explore tab.";
            } else {
                reply = "We are currently fully booked. Please check back later!";
            }
        } else if (msg.includes("food") || msg.includes("dining") || msg.includes("restaurant") || msg.includes("table")) {
            reply = "Our world-class restaurant offers a variety of cuisines. You can reserve a table from the Dining tab!";
        } else if (msg.includes("cancel") || msg.includes("refund")) {
            reply = "For cancellations and refunds, please contact our support team at support@luxstay.com or call our front desk.";
        } else {
            reply = "That's a great question. You can explore our rooms in the Explore tab or book a table in the Dining tab. Let me know if you need help finding something specific!";
        }

        // Simulate a tiny delay for realism
        setTimeout(() => {
            res.json({ reply });
        }, 800);
        
    } catch (err) {
        res.status(500).json({ error: "Sorry, I'm having trouble connecting right now." });
    }
});

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
