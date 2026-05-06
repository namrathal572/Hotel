const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

const dbPath = path.resolve(__dirname, 'hotel.db');
const db = new sqlite3.Database(dbPath);

// Helper to run queries as promises
const query = (sql, params = []) => {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
};

const run = (sql, params = []) => {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function(err) {
            if (err) reject(err);
            else resolve({ id: this.lastID, changes: this.changes });
        });
    });
};

// Initialize Database Schema
const initDb = () => {
    const schema = `
    CREATE TABLE IF NOT EXISTS rooms (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        room_number TEXT NOT NULL UNIQUE,
        type TEXT NOT NULL,
        price REAL NOT NULL,
        floor TEXT NOT NULL,
        status TEXT DEFAULT 'available'
    );

    CREATE TABLE IF NOT EXISTS menu_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        price REAL NOT NULL,
        category TEXT NOT NULL,
        description TEXT,
        status TEXT DEFAULT 'active'
    );

    CREATE TABLE IF NOT EXISTS room_bookings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        booking_ref TEXT NOT NULL UNIQUE,
        guest_name TEXT NOT NULL,
        guest_email TEXT NOT NULL,
        guest_phone TEXT NOT NULL,
        room_id INTEGER,
        check_in TEXT NOT NULL,
        check_out TEXT NOT NULL,
        guests_count INTEGER DEFAULT 1,
        total_price REAL,
        status TEXT DEFAULT 'confirmed',
        FOREIGN KEY (room_id) REFERENCES rooms(id)
    );

    CREATE TABLE IF NOT EXISTS table_bookings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        phone TEXT NOT NULL,
        booking_date TEXT NOT NULL,
        booking_time TEXT NOT NULL,
        adults INTEGER,
        children INTEGER,
        occasion TEXT,
        special_requests TEXT
    );

    CREATE TABLE IF NOT EXISTS venue_bookings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        venue_name TEXT,
        organizer_name TEXT,
        organizer_email TEXT,
        organizer_phone TEXT,
        event_date TEXT,
        duration TEXT,
        event_type TEXT,
        expected_guests INTEGER
    );

    CREATE TABLE IF NOT EXISTS feedback (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guest_name TEXT,
        rating_overall INTEGER,
        rating_checkin INTEGER,
        rating_cleanliness INTEGER,
        rating_facilities INTEGER,
        rating_staff INTEGER,
        rating_food INTEGER,
        comments TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        booking_type TEXT,
        booking_id INTEGER,
        amount REAL,
        payment_method TEXT,
        transaction_id TEXT,
        status TEXT DEFAULT 'completed'
    );

    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password TEXT NOT NULL,
        role TEXT DEFAULT 'staff',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    `;

    db.serialize(() => {
        db.exec(schema, async (err) => {
            if (err) console.error("Schema creation failed", err);
            else {
                // Seed initial rooms if empty
                const rooms = await query("SELECT count(*) as count FROM rooms");
                if (rooms[0].count === 0) {
                    console.log("Seeding initial data...");
                    const initialRooms = [
                        ['101', 'Deluxe Single', 2000, 'F1', 'available'],
                        ['102', 'Deluxe Double', 3500, 'F1', 'occupied'],
                        ['103', 'Suite', 5000, 'F1', 'available'],
                        ['104', 'Presidential', 12000, 'F1', 'occupied'],
                        ['105', 'Standard Single', 1500, 'F1', 'maintenance'],
                        ['201', 'Deluxe Single', 2000, 'F2', 'available'],
                        ['202', 'Deluxe Double', 3500, 'F2', 'available'],
                        ['301', 'Executive Suite', 8500, 'F3', 'occupied'],
                        ['302', 'Penthouse', 25000, 'F3', 'available']
                    ];
                    initialRooms.forEach(r => {
                        db.run("INSERT INTO rooms (room_number, type, price, floor, status) VALUES (?, ?, ?, ?, ?)", r);
                    });
                }
                
                const bookings = await query("SELECT count(*) as count FROM room_bookings");
                if (bookings[0].count === 0) {
                    db.run("INSERT INTO room_bookings (booking_ref, guest_name, guest_email, guest_phone, room_id, check_in, check_out, guests_count, total_price) VALUES ('LUX-SAMPLE1', 'John Doe', 'john@example.com', '1234567890', 2, '2026-04-23', '2026-04-25', 2, 7000)");
                    db.run("INSERT INTO room_bookings (booking_ref, guest_name, guest_email, guest_phone, room_id, check_in, check_out, guests_count, total_price) VALUES ('LUX-SAMPLE2', 'Jane Smith', 'jane@example.com', '9876543210', 4, '2026-04-20', '2026-04-24', 1, 48000)");
                }
                
                const menu = await query("SELECT count(*) as count FROM menu_items");
                if (menu[0].count === 0) {
                    db.run("INSERT INTO menu_items (name, price, category, description, status) VALUES ('Chocolate Milkshake', 120, 'Beverages', 'Dairy chocolate', 'active')");
                    db.run("INSERT INTO menu_items (name, price, category, description, status) VALUES ('Black Pepper Chicken', 220, 'Chicken', 'Spicy chicken', 'active')");
                }

                const adminUser = await query("SELECT * FROM users WHERE email = 'admin@luxstay.com'");
                if (adminUser.length === 0) {
                    db.run("INSERT INTO users (name, email, password, role) VALUES ('Admin', 'admin@luxstay.com', 'admin123', 'admin')");
                    console.log("Admin account created.");
                }
                const testUser = await query("SELECT * FROM users WHERE email = 'nvniranjan02@gmail.com'");
                if (testUser.length === 0) {
                    db.run("INSERT INTO users (name, email, password, role) VALUES ('Niranjan', 'nvniranjan02@gmail.com', '123456', 'customer')");
                    console.log("Test customer account created.");
                }
            }
        });
    });
};

initDb();

module.exports = { query, run };
