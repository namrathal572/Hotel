-- LUXSTAY Hotel Management System - Database Schema

CREATE DATABASE IF NOT EXISTS hotel_system;
USE hotel_system;

-- 1. Users Table
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    email VARCHAR(100) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    role ENUM('admin', 'staff', 'guest') DEFAULT 'guest',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Rooms Table
CREATE TABLE IF NOT EXISTS rooms (
    id INT AUTO_INCREMENT PRIMARY KEY,
    room_number VARCHAR(10) NOT NULL UNIQUE,
    type VARCHAR(50) NOT NULL,
    price DECIMAL(10, 2) NOT NULL,
    floor VARCHAR(5) NOT NULL,
    status ENUM('available', 'occupied', 'maintenance') DEFAULT 'available',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Room Bookings Table
CREATE TABLE IF NOT EXISTS room_bookings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    booking_ref VARCHAR(20) NOT NULL UNIQUE,
    guest_name VARCHAR(100) NOT NULL,
    guest_email VARCHAR(100) NOT NULL,
    guest_phone VARCHAR(20) NOT NULL,
    room_id INT,
    check_in DATE NOT NULL,
    check_out DATE NOT NULL,
    guests_count INT DEFAULT 1,
    total_price DECIMAL(10, 2),
    status ENUM('confirmed', 'pending', 'cancelled', 'completed') DEFAULT 'confirmed',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE SET NULL
);

-- 4. Table Bookings Table (Restaurant)
CREATE TABLE IF NOT EXISTS table_bookings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    booking_date DATE NOT NULL,
    booking_time TIME NOT NULL,
    adults INT DEFAULT 1,
    children INT DEFAULT 0,
    occasion VARCHAR(100),
    special_requests TEXT,
    status ENUM('pending', 'confirmed', 'cancelled') DEFAULT 'confirmed',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 5. Menu Items Table (Restaurant)
CREATE TABLE IF NOT EXISTS menu_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    price DECIMAL(10, 2) NOT NULL,
    category VARCHAR(50) NOT NULL,
    description TEXT,
    image_url VARCHAR(255),
    status ENUM('active', 'inactive') DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 6. Venues Table (Events)
CREATE TABLE IF NOT EXISTS venues (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    location VARCHAR(100),
    description TEXT,
    hourly_rate DECIMAL(10, 2),
    capacity INT,
    image_url VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 7. Venue Bookings Table
CREATE TABLE IF NOT EXISTS venue_bookings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    venue_id INT,
    organizer_name VARCHAR(100) NOT NULL,
    organizer_email VARCHAR(100) NOT NULL,
    organizer_phone VARCHAR(20) NOT NULL,
    event_date DATE NOT NULL,
    duration VARCHAR(50),
    event_type VARCHAR(50),
    expected_guests INT,
    status ENUM('pending', 'confirmed', 'cancelled') DEFAULT 'confirmed',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (venue_id) REFERENCES venues(id) ON DELETE SET NULL
);

-- 8. Feedback Table
CREATE TABLE IF NOT EXISTS feedback (
    id INT AUTO_INCREMENT PRIMARY KEY,
    guest_name VARCHAR(100),
    rating_overall INT,
    rating_checkin INT,
    rating_cleanliness INT,
    rating_facilities INT,
    rating_staff INT,
    rating_food INT,
    comments TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 9. Payments Table
CREATE TABLE IF NOT EXISTS payments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    booking_type ENUM('room', 'table', 'venue') NOT NULL,
    booking_id INT NOT NULL,
    amount DECIMAL(10, 2) NOT NULL,
    payment_method VARCHAR(50),
    transaction_id VARCHAR(100),
    status ENUM('pending', 'completed', 'failed') DEFAULT 'completed',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Seed Initial Data
INSERT INTO rooms (room_number, type, price, floor, status) VALUES 
('101', 'Deluxe Single', 2000, 'F1', 'available'),
('102', 'Deluxe Double', 3500, 'F1', 'occupied'),
('103', 'Suite', 5000, 'F1', 'available'),
('104', 'Presidential Suite', 12000, 'F1', 'occupied'),
('105', 'Standard Single', 1500, 'F1', 'maintenance');

INSERT INTO menu_items (name, price, category, description, status) VALUES 
('Chocolate Milkshake', 120, 'Beverages', 'Dairy chocolate with vanilla extract', 'inactive'),
('Black Pepper Chicken', 220, 'Chicken', 'Deep fried chicken with white pepper sauce', 'active'),
('Pasta Pomodoro', 180, 'Italian', 'Classic pasta with fresh tomato basil sauce', 'active');

INSERT INTO venues (name, location, description, hourly_rate, capacity) VALUES 
('The Garden Pavilion', 'Ground Floor, East Wing', 'Lush open-air pavilion', 250, 80),
('The Crystal Ballroom', '2nd Floor, Main Building', 'Grand ballroom with chandeliers', 1000, 300);
