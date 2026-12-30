
USE lab001_network_management;

-- 1. User roles
CREATE TABLE app_roles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    role_name VARCHAR(50) NOT NULL UNIQUE,
    description VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Application users
CREATE TABLE app_users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    role_id INT NOT NULL,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    status ENUM('active', 'inactive') DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (role_id) REFERENCES app_roles(id)
);

-- 3. Rooms
CREATE TABLE rooms (
    id INT AUTO_INCREMENT PRIMARY KEY,
    room_number VARCHAR(50) NOT NULL UNIQUE,
    description VARCHAR(255),
    vlan_id INT,
    subnet VARCHAR(50),
    gateway_ip VARCHAR(45),
    status ENUM('active', 'inactive') DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 4. Internet packages
CREATE TABLE packages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    package_name VARCHAR(100) NOT NULL UNIQUE,
    download_mbps DECIMAL(10,2) NOT NULL,
    upload_mbps DECIMAL(10,2) NOT NULL,
    price DECIMAL(10,2) DEFAULT 0,
    duration_days INT NULL,
    is_default BOOLEAN DEFAULT FALSE,
    status ENUM('active', 'inactive') DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 5. Room subscriptions
CREATE TABLE room_subscriptions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    room_id INT NOT NULL,
    package_id INT NOT NULL,
    start_date DATETIME NOT NULL,
    expires_at DATETIME NULL,
    status ENUM('active', 'expired', 'cancelled')
        DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (room_id) REFERENCES rooms(id),
    FOREIGN KEY (package_id) REFERENCES packages(id)
);

-- Initial roles
INSERT INTO app_roles (role_name, description)
VALUES
('super_admin', 'Full system access'),
('admin', 'Network administration'),
('operator', 'Limited system operations');

-- Default package: never expires
INSERT INTO packages (
    package_name,
    download_mbps,
    upload_mbps,
    price,
    duration_days,
    is_default
)
VALUES (
    'Free Default',
    3,
    1,
    0,
    NULL,
    TRUE
);
