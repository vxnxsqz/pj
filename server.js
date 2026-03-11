const mysql = require("mysql2"); // ✅ เปลี่ยนจาก mysql → mysql2
const express = require("express");
require("dotenv").config();

const app = express();

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Hash password
const bcrypt = require("bcryptjs");
const saltRounds = 10;

// MySQL Pool
const db = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "project_mobile",
  waitForConnections: true,
  connectionLimit: 10,
  charset: "utf8mb4",
});

// ================= HELPER FUNCTIONS =================

// ✅ generateOrderId() มีแค่อันเดียว ไม่ซ้ำ
async function generateOrderId() {
  const [rows] = await db.promise().query(
    "SELECT order_id FROM orders ORDER BY order_id DESC LIMIT 1"
  );
  let newId = "O001";
  if (rows.length > 0) {
    const num = parseInt(rows[0].order_id.substring(1)) + 1;
    newId = "O" + num.toString().padStart(3, "0");
  }
  return newId;
}

// ✅ เพิ่ม generatePaymentId() ที่หายไป
async function generatePaymentId() {
  const [rows] = await db.promise().query(
    "SELECT payment_id FROM payment ORDER BY payment_id DESC LIMIT 1"
  );
  let newId = "P001";
  if (rows.length > 0) {
    const num = parseInt(rows[0].payment_id.substring(1)) + 1;
    newId = "P" + num.toString().padStart(3, "0");
  }
  return newId;
}

// ================= ROOT =================
app.get("/", (req, res) => {
  res.json({ message: "Menu API for project_mobile" });
});

// ================= MENU =================
app.get("/allMenu", async (req, res) => {
  try {
    const [result] = await db.promise().query(
      "SELECT * FROM menu WHERE deleted_at IS NULL"
    );
    res.json(result);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post("/insertMenu", async (req, res) => {
  try {
    const { category_id, menu_name, price, food_pictures } = req.body;

    const [lastMenu] = await db.promise().query(
      "SELECT menu_id FROM menu ORDER BY menu_id DESC LIMIT 1"
    );

    let newId = "M001";
    if (lastMenu.length > 0) {
      const num = parseInt(lastMenu[0].menu_id.substring(1)) + 1;
      newId = "M" + num.toString().padStart(3, "0");
    }

    await db.promise().query("INSERT INTO menu SET ?", [{
      menu_id: newId,
      category_id,
      menu_name,
      price,
      food_pictures,
    }]);

    res.status(201).json({ message: "Menu created successfully", menu_id: newId });
  } catch (err) {
    res.status(500).json({ error: true, message: err.message });
  }
});

app.put("/updateMenu/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { category_id, menu_name, price, food_pictures } = req.body;
    await db.promise().query(
      "UPDATE menu SET category_id = ?, menu_name = ?, price = ?, food_pictures = ? WHERE menu_id = ?",
      [category_id, menu_name, price, food_pictures, id]
    );
    res.json({ message: "Updated successfully" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.delete("/deleteMenu/:id", async (req, res) => {
  try {
    const { id } = req.params;
    await db.promise().query(
      "UPDATE menu SET deleted_at = NOW() WHERE menu_id = ?",
      [id]
    );
    res.json({ message: "Deleted successfully" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ================= CATEGORY =================
app.get("/allCate", async (req, res) => {
  try {
    const [results] = await db.promise().query("SELECT * FROM category");
    res.json(results);
  } catch (err) {
    res.status(500).json({ error: true, message: err.message });
  }
});

// ================= AUTH =================
app.post("/register", async (req, res) => {
  try {
    const { user_name, user_phone, user_password, role } = req.body;

    // ✅ เช็ค user_name ซ้ำ
    const [existing] = await db.promise().query(
      "SELECT user_id FROM user WHERE user_name = ?",
      [user_name]
    );
    if (existing.length > 0) {
      return res.status(409).json({ error: true, message: "ชื่อผู้ใช้นี้ถูกใช้แล้ว" });
    }

    const [lastUser] = await db.promise().query(
      "SELECT user_id FROM user ORDER BY user_id DESC LIMIT 1"
    );

    let newUserId = "U001";
    if (lastUser.length > 0) {
      const num = parseInt(lastUser[0].user_id.substring(1)) + 1;
      newUserId = "U" + num.toString().padStart(3, "0");
    }

    const hashedPassword = await bcrypt.hash(user_password, saltRounds);

    await db.promise().query("INSERT INTO user SET ?", [{
      user_id: newUserId,
      user_name,
      user_phone,
      user_password: hashedPassword,
      role: role || "cus",
    }]);

    res.status(201).json({
      error: false,
      message: "ลงทะเบียนเรียบร้อยแล้ว!",
      user_id: newUserId,
    });
  } catch (err) {
    console.error("Register Error:", err);
    res.status(500).json({ error: true, message: "เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์" });
  }
});

app.post("/login", async (req, res) => {
  try {
    const { user_name, user_password } = req.body;

    const [users] = await db.promise().query(
      "SELECT * FROM user WHERE user_name = ?",
      [user_name]
    );

    if (users.length === 0) {
      return res.status(401).json({
        error: true,
        message: "ไม่พบชื่อผู้ใช้งานนี้ในระบบ",
        user_id: "",
        role: "",
      });
    }

    const user = users[0];
    const isMatch = await bcrypt.compare(user_password, user.user_password);

    if (!isMatch) {
      return res.status(401).json({
        error: true,
        message: "รหัสผ่านไม่ถูกต้อง",
        user_id: "",
        role: "",
      });
    }

    res.json({
      error: false,
      message: "เข้าสู่ระบบสำเร็จ!",
      user_id: user.user_id,
      user_name: user.user_name,
      role: user.role,
    });
  } catch (err) {
    console.error("Login Error:", err);
    res.status(500).json({
      error: true,
      message: "เกิดข้อผิดพลาดที่เซิร์ฟเวอร์",
      user_id: "",
      role: "",
    });
  }
});

// ================= USER PROFILE =================
app.get("/user/:id", async (req, res) => {
  try {
    const [users] = await db.promise().query(
      "SELECT user_id, user_name, user_phone, role FROM user WHERE user_id = ?",
      [req.params.id]
    );
    if (users.length === 0) {
      return res.status(404).json({ error: true, message: "User not found" });
    }
    res.json({ error: false, data: users[0] });
  } catch (err) {
    res.status(500).json({ error: true, message: err.message });
  }
});

app.put("/user/:id", async (req, res) => {
  try {
    const { user_name, user_phone } = req.body;
    await db.promise().query(
      "UPDATE user SET user_name = ?, user_phone = ? WHERE user_id = ?",
      [user_name, user_phone, req.params.id]
    );
    res.json({ error: false, message: "Profile updated successfully" });
  } catch (err) {
    res.status(500).json({ error: true, message: err.message });
  }
});

app.put("/user/payment/:id", async (req, res) => {
  try {
    const { methodId } = req.body;
    await db.promise().query(
      "UPDATE user SET Paymentmethod_id = ? WHERE user_id = ?",
      [methodId, req.params.id]
    );
    res.json({ error: false, message: "Payment method updated" });
  } catch (err) {
    res.status(500).json({ error: true, message: err.message });
  }
});

// ================= ORDER (CUSTOMER) =================
app.post("/createOrder", async (req, res) => {
  const connection = await db.promise().getConnection();
  try {
    await connection.beginTransaction();
    const { user_id, table_no, items, detail } = req.body;

    if (!user_id || !items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: "Invalid order data" });
    }

    const newOrderId = await generateOrderId();

    await connection.query(
      "INSERT INTO orders (order_id, user_id, status) VALUES (?, ?, ?)",
      [newOrderId, user_id, "wait"]
    );

    for (const item of items) {
      const subtotal = item.price * item.qty;
      await connection.query(
        "INSERT INTO orderdetail (order_id, menu_id, quantity, subtotal, table_no, detail) VALUES (?, ?, ?, ?, ?, ?)",
        [newOrderId, item.menu_id, item.qty, subtotal, table_no, detail || ""]
      );
    }

    await connection.commit();
    res.json({ success: true, message: "สั่งอาหารสำเร็จ", order_id: newOrderId });
  } catch (err) {
    await connection.rollback();
    console.error("createOrder Error:", err.message);
    res.status(500).json({ success: false, message: err.message });
  } finally {
    connection.release();
  }
});

// แก้โน้ต
app.put("/order/detail/note/:orderId/:menuId", async (req, res) => {
  try {
    const { orderId, menuId } = req.params;
    const { detail } = req.body;
    await db.promise().query(
      "UPDATE orderdetail SET detail = ? WHERE order_id = ? AND menu_id = ?",
      [detail, orderId, menuId]
    );
    res.json({ success: true, message: "อัปเดตโน้ตเรียบร้อย" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});
app.get("/user/orders/:userId", async (req, res) => {
    try {
        const { userId } = req.params;
        const sql = `
            SELECT o.order_id, MAX(od.table_no) as table_no, o.status, SUM(od.subtotal) as total 
            FROM orders o 
            JOIN orderdetail od ON o.order_id = od.order_id 
            WHERE o.user_id = ?
            GROUP BY o.order_id 
            ORDER BY o.order_id DESC
        `;
        const [rows] = await db.promise().query(sql, [userId]);
        res.json(rows);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// ================= ADMIN: ORDERS =================
// ✅ path: /admin/orders (ตรงกับ ProjectAPI.kt)
app.get("/admin/orders", async (req, res) => {
  try {
    const { status } = req.query;
    let sql = `
      SELECT o.order_id, MAX(od.table_no) as table_no, o.status, SUM(od.subtotal) as total
      FROM orders o
      JOIN orderdetail od ON o.order_id = od.order_id
    `;
    const params = [];
    if (status) {
      sql += " WHERE o.status = ?";
      params.push(status);
    }
    sql += " GROUP BY o.order_id ORDER BY o.order_id DESC";

    const [rows] = await db.promise().query(sql, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ✅ path: /admin/order/:id (ตรงกับ ProjectAPI.kt)
app.get("/admin/order/:id", async (req, res) => {
  try {
    const [rows] = await db.promise().query(
      `SELECT od.menu_id, m.menu_name, od.quantity as qty, m.price, od.subtotal, od.detail
       FROM orderdetail od
       JOIN menu m ON od.menu_id = m.menu_id
       WHERE od.order_id = ?`,
      [req.params.id]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ✅ path: /admin/order/status/:orderId (ตรงกับ ProjectAPI.kt)
app.put("/admin/order/status/:orderId", async (req, res) => {
  const connection = await db.promise().getConnection();
  try {
    await connection.beginTransaction();
    const { orderId } = req.params;
    const { status } = req.body;

    await connection.query(
      "UPDATE orders SET status = ? WHERE order_id = ?",
      [status, orderId]
    );

    if (status === "complete") {
      const [orderRows] = await connection.query(
        "SELECT SUM(subtotal) as total_amount FROM orderdetail WHERE order_id = ?",
        [orderId]
      );
      const totalAmount = orderRows[0].total_amount || 0;
      const paymentId = await generatePaymentId();

      await connection.query(
        "INSERT INTO payment (payment_id, order_id, amount, payment_method, payment_status) VALUES (?, ?, ?, ?, ?)",
        [paymentId, orderId, totalAmount, "Cash", "paid"]
      );
      console.log(`Payment recorded: ${paymentId} for Order ${orderId}`);
    }

    await connection.commit();
    res.json({ success: true });
  } catch (err) {
    await connection.rollback();
    res.status(500).json({ success: false, message: err.message });
  } finally {
    connection.release();
  }
});

// ✅ path: /admin/order/detail/:orderId/:menuId (ตรงกับ ProjectAPI.kt)
app.put("/admin/order/detail/:orderId/:menuId", async (req, res) => {
  try {
    const { orderId, menuId } = req.params;
    const { quantity } = req.body;
    const [menu] = await db.promise().query(
      "SELECT price FROM menu WHERE menu_id = ?",
      [menuId]
    );
    const subtotal = menu[0].price * quantity;
    await db.promise().query(
      "UPDATE orderdetail SET quantity = ?, subtotal = ? WHERE order_id = ? AND menu_id = ?",
      [quantity, subtotal, orderId, menuId]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete("/admin/order/detail/:orderId/:menuId", async (req, res) => {
  try {
    const { orderId, menuId } = req.params;
    await db.promise().query(
      "DELETE FROM orderdetail WHERE order_id = ? AND menu_id = ?",
      [orderId, menuId]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ================= ADMIN: SUMMARY =================
app.get("/admin/summary", async (req, res) => {
  try {
    const { period } = req.query;
    let dateFormat = "%Y-%m-%d";
    let groupBy = "DATE(paid_at)";

    if (period === "week") {
      dateFormat = "%Y-w%u";
      groupBy = "YEARWEEK(paid_at, 1)";
    } else if (period === "month") {
      dateFormat = "%Y-%m";
      groupBy = "DATE_FORMAT(paid_at, '%Y-%m')";
    } else if (period === "year") {
      dateFormat = "%Y";
      groupBy = "YEAR(paid_at)";
    }

    const sql = `
      SELECT
        DATE_FORMAT(paid_at, '${dateFormat}') as label,
        SUM(amount) as total_sales,
        COUNT(payment_id) as order_count
      FROM payment
      WHERE payment_status = 'paid'
      GROUP BY ${groupBy}
      ORDER BY label DESC
      LIMIT 30
    `;

    const [rows] = await db.promise().query(sql);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ================= START SERVER =================
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});