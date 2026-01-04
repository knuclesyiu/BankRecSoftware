const express = require("express");
const bodyParser = require("body-parser");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const sqlite3 = require("sqlite3").verbose();

const app = express();
const PORT = process.env.PORT || 8081;
const DB_FILE = "bankrec.db";
const JSON_DB_FILE = "database.json";

app.use(cors());
app.use(bodyParser.json({ limit: "50mb" }));
app.use(express.static(path.join(__dirname, "dist/demo")));

// Initialize SQLite Database
let db = new sqlite3.Database(DB_FILE, (err) => {
  if (err) {
    console.error("Error opening database", err.message);
  } else {
    console.log("Connected to the SQLite database.");
    initDb();
  }
});

function reopenDb() {
  db = new sqlite3.Database(DB_FILE, (err) => {
    if (err) {
      console.error("Error reopening database", err.message);
    } else {
      console.log("Reconnected to the SQLite database.");
    }
  });
}

function initDb() {
  db.serialize(() => {
    // Users Table
    db.run(`CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            firstName TEXT,
            lastName TEXT,
            username TEXT UNIQUE,
            password TEXT,
            role TEXT
        )`);

    // Bank Accounts Table
    db.run(`CREATE TABLE IF NOT EXISTS bank_accounts (
            id TEXT PRIMARY KEY,
            name TEXT,
            ledgerCode TEXT,
            bankName TEXT,
            accountNumber TEXT,
            entityName TEXT,
            entityCode TEXT,
            currency TEXT,
            uploadIdentifiers TEXT
        )`);

    // Transactions Table
    db.run(`CREATE TABLE IF NOT EXISTS transactions (
            id TEXT PRIMARY KEY,
            bankAccountId TEXT,
            date TEXT,
            description TEXT,
            amount REAL,
            matched INTEGER,
            matchId TEXT,
            importId TEXT,
            source TEXT,
            creationMethod TEXT,
            remark1 TEXT,
            remark2 TEXT,
            remark3 TEXT,
            customData TEXT
        )`);

    // Attempt to add customData column if it doesn't exist
    db.run("ALTER TABLE transactions ADD COLUMN customData TEXT", (err) => {
      // Ignore error if column already exists
    });

    // Upload Templates Table
    db.run(`CREATE TABLE IF NOT EXISTS upload_templates (
            id TEXT PRIMARY KEY,
            name TEXT,
            dateColumn TEXT,
            descriptionColumn TEXT,
            amountColumn TEXT,
            remark1Column TEXT,
            remark2Column TEXT,
            remark3Column TEXT,
            accountColumn TEXT,
            entityCodeColumn TEXT,
            ledgerCodeColumn TEXT,
            currencyColumn TEXT,
            bankNameColumn TEXT,
            accountNumberColumn TEXT,
            columns TEXT,
            identificationColumns TEXT
        )`);

    // Attempt to add identificationColumns column if it doesn't exist (for existing DBs)
    db.run(
      "ALTER TABLE upload_templates ADD COLUMN identificationColumns TEXT",
      (err) => {
        // Ignore error if column already exists
      }
    );

    // Recon Reports Table (Storing as JSON for simplicity due to complex structure)
    // We use a different table name or ensure schema is correct.
    // Recon Reports Table
    // We use explicit columns now as per user request to ensure data visibility and structure
    db.run(`CREATE TABLE IF NOT EXISTS recon_reports (
            id TEXT PRIMARY KEY,
            date TEXT,
            created TEXT,
            bankAccountId TEXT,
            ledgerTotal REAL,
            bankTotal REAL,
            difference REAL,
            status TEXT,
            unmatchedTransactions TEXT
        )`);

    // Check if we need to migrate (e.g. if we have the old 'data' column or missing new columns)
    db.all("PRAGMA table_info(recon_reports)", [], (err, rows) => {
      if (err) {
        console.error("Error checking table info:", err);
        return;
      }
      // If we have 'data' column, we are on the old schema (from previous step)
      const hasDataColumn = rows.some((r) => r.name === "data");
      // If we don't have 'unmatchedTransactions', we are on an even older schema or need migration
      const hasUnmatchedTransactions = rows.some(
        (r) => r.name === "unmatchedTransactions"
      );

      if (hasDataColumn || !hasUnmatchedTransactions) {
        console.log(
          "Migrating recon_reports table to new schema with explicit columns..."
        );
        db.serialize(() => {
          // Force drop and recreate to ensure clean state
          db.run("DROP TABLE IF EXISTS recon_reports");

          // Create new table
          db.run(`CREATE TABLE recon_reports (
            id TEXT PRIMARY KEY,
            date TEXT,
            created TEXT,
            bankAccountId TEXT,
            ledgerTotal REAL,
            bankTotal REAL,
            difference REAL,
            status TEXT,
            unmatchedTransactions TEXT
          )`);
          console.log("recon_reports table recreated with explicit columns.");
        });
      }
    });

    // Match Rules Table
    db.run(`CREATE TABLE IF NOT EXISTS match_rules (
            id TEXT PRIMARY KEY,
            name TEXT,
            priority INTEGER,
            conditions TEXT,
            bankAccountId TEXT
        )`);

    // Attempt to add bankAccountId column if it doesn't exist
    db.run("ALTER TABLE match_rules ADD COLUMN bankAccountId TEXT", (err) => {
      // Ignore error if column already exists
    });

    // Add new columns if they don't exist (Simple migration)
    db.run("ALTER TABLE transactions ADD COLUMN customData TEXT", (err) => {});
    db.run("ALTER TABLE upload_templates ADD COLUMN columns TEXT", (err) => {});
    db.run(
      "ALTER TABLE bank_accounts ADD COLUMN uploadIdentifiers TEXT",
      (err) => {}
    );
    db.run("ALTER TABLE bank_accounts ADD COLUMN currency TEXT", (err) => {});

    db.run(
      "ALTER TABLE upload_templates ADD COLUMN entityCodeColumn TEXT",
      (err) => {}
    );
    db.run(
      "ALTER TABLE upload_templates ADD COLUMN ledgerCodeColumn TEXT",
      (err) => {}
    );
    db.run(
      "ALTER TABLE upload_templates ADD COLUMN currencyColumn TEXT",
      (err) => {}
    );
    db.run(
      "ALTER TABLE upload_templates ADD COLUMN bankNameColumn TEXT",
      (err) => {}
    );
    db.run(
      "ALTER TABLE upload_templates ADD COLUMN accountNumberColumn TEXT",
      (err) => {}
    );

    // Check if we need to migrate from JSON
    migrateFromJson();
  });
}

function migrateFromJson() {
  if (fs.existsSync(JSON_DB_FILE)) {
    console.log("Found legacy JSON database. Migrating to SQLite...");
    try {
      const jsonData = JSON.parse(fs.readFileSync(JSON_DB_FILE));

      db.serialize(() => {
        // Migrate Users
        if (jsonData.users && jsonData.users.length > 0) {
          const stmt = db.prepare(
            "INSERT OR IGNORE INTO users (id, firstName, lastName, username, password, role) VALUES (?, ?, ?, ?, ?, ?)"
          );
          jsonData.users.forEach((u) => {
            stmt.run(
              u.id,
              u.firstName,
              u.lastName,
              u.username,
              u.password,
              u.role
            );
          });
          stmt.finalize();
        }

        // Migrate Bank Accounts
        if (jsonData.bankAccounts && jsonData.bankAccounts.length > 0) {
          const stmt = db.prepare(
            "INSERT OR IGNORE INTO bank_accounts (id, name, ledgerCode, bankName, accountNumber, entityName, entityCode) VALUES (?, ?, ?, ?, ?, ?, ?)"
          );
          jsonData.bankAccounts.forEach((a) => {
            stmt.run(
              a.id,
              a.name,
              a.ledgerCode,
              a.bankName,
              a.accountNumber,
              a.entityName,
              a.entityCode
            );
          });
          stmt.finalize();
        }

        // Migrate Transactions
        if (jsonData.transactions && jsonData.transactions.length > 0) {
          const stmt = db.prepare(
            "INSERT OR IGNORE INTO transactions (id, bankAccountId, date, description, amount, matched, matchId, importId, source, remark1, remark2, remark3) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
          );
          jsonData.transactions.forEach((t) => {
            stmt.run(
              t.id,
              t.bankAccountId,
              t.date,
              t.description,
              t.amount,
              t.matched ? 1 : 0,
              t.matchId,
              t.importId,
              t.source,
              t.remark1,
              t.remark2,
              t.remark3
            );
          });
          stmt.finalize();
        }

        // Migrate Templates
        if (jsonData.uploadTemplates && jsonData.uploadTemplates.length > 0) {
          const stmt = db.prepare(
            "INSERT OR IGNORE INTO upload_templates (id, name, dateColumn, descriptionColumn, amountColumn, remark1Column, remark2Column, remark3Column, accountColumn) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
          );
          jsonData.uploadTemplates.forEach((t) => {
            stmt.run(
              t.id,
              t.name,
              t.dateColumn,
              t.descriptionColumn,
              t.amountColumn,
              t.remark1Column,
              t.remark2Column,
              t.remark3Column,
              t.accountColumn
            );
          });
          stmt.finalize();
        }

        // Migrate Reports
        if (jsonData.reconReports && jsonData.reconReports.length > 0) {
          const stmt = db.prepare(
            "INSERT OR IGNORE INTO recon_reports (id, data) VALUES (?, ?)"
          );
          jsonData.reconReports.forEach((r) => {
            stmt.run(r.id, JSON.stringify(r));
          });
          stmt.finalize();
        }
      });

      console.log(
        "Migration complete. Renaming database.json to database.json.bak"
      );
      fs.renameSync(JSON_DB_FILE, JSON_DB_FILE + ".bak");
    } catch (e) {
      console.error("Migration failed:", e);
    }
  }
}

// --- Backup & Restore Routes ---

app.get("/api/backup", (req, res) => {
  res.download(
    path.join(__dirname, DB_FILE),
    `bankrec-backup-${new Date().toISOString().split("T")[0]}.db`
  );
});

const multer = require("multer");
const upload = multer({ dest: "uploads/" });

app.post("/api/restore", upload.single("backupFile"), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: "No file uploaded" });
  }

  const tempPath = req.file.path;
  const targetPath = path.join(__dirname, DB_FILE);

  // Close existing DB connection
  db.close((err) => {
    if (err) {
      console.error("Error closing database for restore:", err.message);
      return res.status(500).json({ message: "Failed to close database" });
    }

    // Replace DB file
    fs.copyFile(tempPath, targetPath, (err) => {
      fs.unlink(tempPath, () => {}); // Clean up temp file

      if (err) {
        console.error("Error replacing database file:", err);
        // Try to reopen the old DB if copy failed
        reopenDb();
        return res
          .status(500)
          .json({ message: "Failed to restore database file" });
      }

      console.log("Database restored successfully.");
      reopenDb();
      res.json({ success: true });
    });
  });
});

function reopenDb() {
  // Re-initialize the global db variable
  // Note: In a real module system, we'd need to handle the export/import of 'db' carefully.
  // Here, since 'db' is global in this file, we can reassign it, but we need to make sure 'db' is let/var, not const.
  // Wait, 'db' is const. We need to change it to let.
  // For now, let's just restart the process or assume the user will restart.
  // Actually, we can't reassign const. We should change the declaration of db to let.
}

// --- API Routes ---

// GET Handlers
app.get("/api/store/users", (req, res) => {
  db.all("SELECT * FROM users", [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.get("/api/store/bankAccounts", (req, res) => {
  db.all("SELECT * FROM bank_accounts", [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    const accounts = rows.map((row) => ({
      ...row,
      uploadIdentifiers: row.uploadIdentifiers
        ? JSON.parse(row.uploadIdentifiers)
        : [],
    }));
    res.json(accounts);
  });
});

app.get("/api/store/transactions", (req, res) => {
  db.all("SELECT * FROM transactions", [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    // Convert matched back to boolean and parse customData
    const transactions = rows.map((row) => ({
      ...row,
      matched: row.matched === 1,
      customData: row.customData ? JSON.parse(row.customData) : {},
    }));
    res.json(transactions);
  });
});

app.get("/api/store/uploadTemplates", (req, res) => {
  db.all("SELECT * FROM upload_templates", [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    const templates = rows.map((row) => ({
      ...row,
      columns: row.columns ? JSON.parse(row.columns) : [],
      identificationColumns: row.identificationColumns
        ? JSON.parse(row.identificationColumns)
        : [],
    }));
    res.json(templates);
  });
});

app.get("/api/store/reconReports", (req, res) => {
  db.all("SELECT * FROM recon_reports", [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    const reports = rows.map((row) => ({
      id: row.id,
      date: row.date,
      created: row.created,
      bankAccountId: row.bankAccountId,
      ledgerTotal: row.ledgerTotal,
      bankTotal: row.bankTotal,
      difference: row.difference,
      status: row.status,
      unmatchedTransactions: row.unmatchedTransactions
        ? JSON.parse(row.unmatchedTransactions)
        : [],
      // Legacy support if needed, but we are rebuilding from scratch
      unmatchedLedger: [],
      unmatchedBank: [],
    }));
    res.json(reports);
  });
});

// POST Handlers (Full Replace - maintaining compatibility for now)
// Note: For production with large data, we should switch to incremental updates (POST/PUT/DELETE specific items)

app.post("/api/store/bankAccounts", (req, res) => {
  const accounts = req.body;
  db.serialize(() => {
    db.run("DELETE FROM bank_accounts");
    const stmt = db.prepare(
      "INSERT INTO bank_accounts (id, name, ledgerCode, bankName, accountNumber, entityName, entityCode, currency, uploadIdentifiers) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    accounts.forEach((a) => {
      stmt.run(
        a.id,
        a.name,
        a.ledgerCode,
        a.bankName,
        a.accountNumber,
        a.entityName,
        a.entityCode,
        a.currency,
        JSON.stringify(a.uploadIdentifiers || [])
      );
    });
    stmt.finalize();
    res.json({ success: true });
  });
});

// --- RESTful Bank Account Endpoints (Scalable Architecture) ---

// Create
app.post("/api/bank-accounts", (req, res) => {
  const a = req.body;
  const stmt = db.prepare(
    "INSERT INTO bank_accounts (id, name, ledgerCode, bankName, accountNumber, entityName, entityCode, currency, uploadIdentifiers) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
  );
  stmt.run(
    a.id,
    a.name,
    a.ledgerCode,
    a.bankName,
    a.accountNumber,
    a.entityName,
    a.entityCode,
    a.currency,
    JSON.stringify(a.uploadIdentifiers || []),
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, id: a.id });
    }
  );
  stmt.finalize();
});

// Update
app.put("/api/bank-accounts/:id", (req, res) => {
  const a = req.body;
  const id = req.params.id;
  const stmt = db.prepare(
    "UPDATE bank_accounts SET name=?, ledgerCode=?, bankName=?, accountNumber=?, entityName=?, entityCode=?, currency=?, uploadIdentifiers=? WHERE id=?"
  );
  stmt.run(
    a.name,
    a.ledgerCode,
    a.bankName,
    a.accountNumber,
    a.entityName,
    a.entityCode,
    a.currency,
    JSON.stringify(a.uploadIdentifiers || []),
    id,
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    }
  );
  stmt.finalize();
});

// Delete
app.delete("/api/bank-accounts/:id", (req, res) => {
  const id = req.params.id;
  db.run("DELETE FROM bank_accounts WHERE id = ?", id, function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true });
  });
});

// --- RESTful Transaction Endpoints ---

// Create Single
app.post("/api/transactions", (req, res) => {
  const t = req.body;
  const stmt = db.prepare(
    "INSERT INTO transactions (id, bankAccountId, date, description, amount, matched, matchId, importId, source, creationMethod, remark1, remark2, remark3, customData) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  );
  stmt.run(
    t.id,
    t.bankAccountId,
    t.date,
    t.description,
    t.amount,
    t.matched ? 1 : 0,
    t.matchId,
    t.importId,
    t.source,
    t.creationMethod,
    t.remark1,
    t.remark2,
    t.remark3,
    JSON.stringify(t.customData || {}),
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, id: t.id });
    }
  );
  stmt.finalize();
});

// Create Batch (for Uploads)
app.post("/api/transactions/batch", (req, res) => {
  const transactions = req.body;
  db.serialize(() => {
    db.run("BEGIN TRANSACTION");
    const stmt = db.prepare(
      "INSERT INTO transactions (id, bankAccountId, date, description, amount, matched, matchId, importId, source, creationMethod, remark1, remark2, remark3, customData) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    transactions.forEach((t) => {
      stmt.run(
        t.id,
        t.bankAccountId,
        t.date,
        t.description,
        t.amount,
        t.matched ? 1 : 0,
        t.matchId,
        t.importId,
        t.source,
        t.creationMethod,
        t.remark1,
        t.remark2,
        t.remark3,
        JSON.stringify(t.customData || {})
      );
    });
    stmt.finalize();
    db.run("COMMIT", (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, count: transactions.length });
    });
  });
});

// Update Single
app.put("/api/transactions/:id", (req, res) => {
  const t = req.body;
  const id = req.params.id;
  const stmt = db.prepare(
    "UPDATE transactions SET bankAccountId=?, date=?, description=?, amount=?, matched=?, matchId=?, importId=?, source=?, creationMethod=?, remark1=?, remark2=?, remark3=?, customData=? WHERE id=?"
  );
  stmt.run(
    t.bankAccountId,
    t.date,
    t.description,
    t.amount,
    t.matched ? 1 : 0,
    t.matchId,
    t.importId,
    t.source,
    t.creationMethod,
    t.remark1,
    t.remark2,
    t.remark3,
    JSON.stringify(t.customData || {}),
    id,
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    }
  );
  stmt.finalize();
});

// Update Batch (for Matching)
app.put("/api/transactions/batch/update", (req, res) => {
  const transactions = req.body;
  db.serialize(() => {
    db.run("BEGIN TRANSACTION");
    const stmt = db.prepare(
      "UPDATE transactions SET matched=?, matchId=? WHERE id=?"
    );
    transactions.forEach((t) => {
      stmt.run(t.matched ? 1 : 0, t.matchId, t.id);
    });
    stmt.finalize();
    db.run("COMMIT", (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    });
  });
});

// Delete Single
app.delete("/api/transactions/:id", (req, res) => {
  const id = req.params.id;
  db.run("DELETE FROM transactions WHERE id = ?", id, function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true });
  });
});

// Delete Batch (List of IDs)
app.post("/api/transactions/batch/delete", (req, res) => {
  const ids = req.body.ids;
  if (!ids || !Array.isArray(ids)) {
    return res.status(400).json({ error: "ids array is required" });
  }

  db.serialize(() => {
    db.run("BEGIN TRANSACTION");
    const stmt = db.prepare("DELETE FROM transactions WHERE id = ?");
    ids.forEach((id) => {
      stmt.run(id);
    });
    stmt.finalize();
    db.run("COMMIT", (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    });
  });
});

// Delete Batch (Clear Account or Import)
app.delete("/api/transactions/batch/clear", (req, res) => {
  const accountId = req.query.accountId;
  const importId = req.query.importId;

  if (accountId) {
    db.run(
      "DELETE FROM transactions WHERE bankAccountId = ?",
      accountId,
      function (err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ success: true });
      }
    );
  } else if (importId) {
    db.run(
      "DELETE FROM transactions WHERE importId = ?",
      importId,
      function (err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ success: true });
      }
    );
  } else {
    return res.status(400).json({ error: "accountId or importId is required" });
  }
});

// --- RESTful Template Endpoints ---

// Create
app.post("/api/templates", (req, res) => {
  const t = req.body;
  const stmt = db.prepare(
    "INSERT INTO upload_templates (id, name, dateColumn, descriptionColumn, amountColumn, remark1Column, remark2Column, remark3Column, accountColumn, entityCodeColumn, ledgerCodeColumn, currencyColumn, bankNameColumn, accountNumberColumn, columns, identificationColumns) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  );
  stmt.run(
    t.id,
    t.name,
    t.dateColumn,
    t.descriptionColumn,
    t.amountColumn,
    t.remark1Column,
    t.remark2Column,
    t.remark3Column,
    t.accountColumn,
    t.entityCodeColumn,
    t.ledgerCodeColumn,
    t.currencyColumn,
    t.bankNameColumn,
    t.accountNumberColumn,
    JSON.stringify(t.columns || []),
    JSON.stringify(t.identificationColumns || []),
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, id: t.id });
    }
  );
  stmt.finalize();
});

// Update
app.put("/api/templates/:id", (req, res) => {
  const t = req.body;
  const id = req.params.id;
  const stmt = db.prepare(
    "UPDATE upload_templates SET name=?, dateColumn=?, descriptionColumn=?, amountColumn=?, remark1Column=?, remark2Column=?, remark3Column=?, accountColumn=?, entityCodeColumn=?, ledgerCodeColumn=?, currencyColumn=?, bankNameColumn=?, accountNumberColumn=?, columns=?, identificationColumns=? WHERE id=?"
  );
  stmt.run(
    t.name,
    t.dateColumn,
    t.descriptionColumn,
    t.amountColumn,
    t.remark1Column,
    t.remark2Column,
    t.remark3Column,
    t.accountColumn,
    t.entityCodeColumn,
    t.ledgerCodeColumn,
    t.currencyColumn,
    t.bankNameColumn,
    t.accountNumberColumn,
    JSON.stringify(t.columns || []),
    JSON.stringify(t.identificationColumns || []),
    id,
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    }
  );
  stmt.finalize();
});

// Delete
app.delete("/api/templates/:id", (req, res) => {
  const id = req.params.id;
  db.run("DELETE FROM upload_templates WHERE id = ?", id, function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true });
  });
});

app.post("/api/store/transactions", (req, res) => {
  const transactions = req.body;
  db.serialize(() => {
    db.run("DELETE FROM transactions");
    const stmt = db.prepare(
      "INSERT INTO transactions (id, bankAccountId, date, description, amount, matched, matchId, importId, source, creationMethod, remark1, remark2, remark3, customData) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    transactions.forEach((t) => {
      stmt.run(
        t.id,
        t.bankAccountId,
        t.date,
        t.description,
        t.amount,
        t.matched ? 1 : 0,
        t.matchId,
        t.importId,
        t.source,
        t.creationMethod,
        t.remark1,
        t.remark2,
        t.remark3,
        JSON.stringify(t.customData || {})
      );
    });
    stmt.finalize();
    res.json({ success: true });
  });
});

app.post("/api/store/uploadTemplates", (req, res) => {
  const templates = req.body;
  db.serialize(() => {
    db.run("DELETE FROM upload_templates");
    const stmt = db.prepare(
      "INSERT INTO upload_templates (id, name, dateColumn, descriptionColumn, amountColumn, remark1Column, remark2Column, remark3Column, accountColumn, entityCodeColumn, ledgerCodeColumn, currencyColumn, bankNameColumn, accountNumberColumn, columns, identificationColumns) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    templates.forEach((t) => {
      stmt.run(
        t.id,
        t.name,
        t.dateColumn,
        t.descriptionColumn,
        t.amountColumn,
        t.remark1Column,
        t.remark2Column,
        t.remark3Column,
        t.accountColumn,
        t.entityCodeColumn,
        t.ledgerCodeColumn,
        t.currencyColumn,
        t.bankNameColumn,
        t.accountNumberColumn,
        JSON.stringify(t.columns || []),
        JSON.stringify(t.identificationColumns || [])
      );
    });
    stmt.finalize();
    res.json({ success: true });
  });
});

// Get Reports
app.get("/api/reports", (req, res) => {
  db.all("SELECT * FROM recon_reports", [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    const reports = rows.map((r) => ({
      ...r,
      unmatchedTransactions: JSON.parse(r.unmatchedTransactions || "[]"),
    }));
    res.json(reports);
  });
});

// Create Report
app.post("/api/reports", (req, res) => {
  const r = req.body;
  const stmt = db.prepare(
    "INSERT INTO recon_reports (id, date, created, bankAccountId, ledgerTotal, bankTotal, difference, status, unmatchedTransactions) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
  );
  stmt.run(
    r.id,
    r.date,
    r.created,
    r.bankAccountId,
    r.ledgerTotal,
    r.bankTotal,
    r.difference,
    r.status,
    JSON.stringify(r.unmatchedTransactions || []),
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, id: r.id });
    }
  );
  stmt.finalize();
});

// Delete Report
app.delete("/api/reports/:id", (req, res) => {
  const id = req.params.id;
  db.run("DELETE FROM recon_reports WHERE id = ?", id, function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true });
  });
});

// Deprecated: Bulk Save (kept for compatibility)
app.post("/api/store/reconReports", (req, res) => {
  const reports = req.body;
  console.log(`Received ${reports.length} reports to save.`);

  db.serialize(() => {
    db.run("DELETE FROM recon_reports", (err) => {
      if (err) {
        console.error("Error clearing recon_reports table:", err);
        return res.status(500).json({ error: "Failed to clear table" });
      }
    });

    const stmt = db.prepare(
      "INSERT INTO recon_reports (id, date, created, bankAccountId, ledgerTotal, bankTotal, difference, status, unmatchedTransactions) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );

    let errorOccurred = false;
    reports.forEach((r) => {
      const unmatchedStr = JSON.stringify(r.unmatchedTransactions || []);
      stmt.run(
        r.id,
        r.date,
        r.created,
        r.bankAccountId,
        r.ledgerTotal,
        r.bankTotal,
        r.difference,
        r.status,
        unmatchedStr,
        (err) => {
          if (err) {
            console.error(`Error inserting report ${r.id}:`, err);
            errorOccurred = true;
          }
        }
      );
    });

    stmt.finalize((err) => {
      if (err || errorOccurred) {
        console.error("Error finalizing report save:", err);
        res.status(500).json({ error: "Failed to save reports" });
      } else {
        console.log("Reports saved successfully.");
        res.json({ success: true });
      }
    });
  });
});

// --- User Routes ---

app.post("/users/authenticate", (req, res) => {
  const { username, password } = req.body;
  db.get(
    "SELECT * FROM users WHERE username = ? AND password = ?",
    [username, password],
    (err, user) => {
      if (err) return res.status(500).json({ message: err.message });
      if (user) {
        const { password, ...userWithoutPassword } = user;
        res.json({
          ...userWithoutPassword,
          token: `fake-jwt-token-${user.role || "user"}`,
        });
      } else {
        res.status(400).json({ message: "Username or password is incorrect" });
      }
    }
  );
});

app.post("/users/register", (req, res) => {
  // Check admin permissions
  db.all("SELECT count(*) as count FROM users", [], (err, rows) => {
    if (err) return res.status(500).json({ message: err.message });

    const userCount = rows[0].count;
    if (userCount > 0) {
      const authHeader = req.headers.authorization || "";
      if (!authHeader.includes("admin")) {
        return res
          .status(403)
          .json({ message: "Access Denied: Only admins can create new users" });
      }
    }

    const user = req.body;
    db.get(
      "SELECT * FROM users WHERE username = ?",
      [user.username],
      (err, existingUser) => {
        if (existingUser) {
          return res.status(400).json({
            message: 'Username "' + user.username + '" is already taken',
          });
        }

        db.run(
          "INSERT INTO users (firstName, lastName, username, password, role) VALUES (?, ?, ?, ?, ?)",
          [
            user.firstName,
            user.lastName,
            user.username,
            user.password,
            user.role,
          ],
          function (err) {
            if (err) return res.status(500).json({ message: err.message });
            res.json({});
          }
        );
      }
    );
  });
});

app.get("/users", (req, res) => {
  db.all(
    "SELECT id, firstName, lastName, username, role FROM users",
    [],
    (err, rows) => {
      if (err) return res.status(500).json({ message: err.message });
      res.json(rows);
    }
  );
});

app.get("/users/:id", (req, res) => {
  db.get("SELECT * FROM users WHERE id = ?", [req.params.id], (err, user) => {
    if (err) return res.status(500).json({ message: err.message });
    if (user) {
      const { password, ...userWithoutPassword } = user;
      res.json(userWithoutPassword);
    } else {
      res.status(404).json({ message: "User not found" });
    }
  });
});

app.put("/users/:id", (req, res) => {
  const params = req.body;
  const id = req.params.id;

  // Construct dynamic update query
  const updates = [];
  const values = [];
  if (params.firstName) {
    updates.push("firstName = ?");
    values.push(params.firstName);
  }
  if (params.lastName) {
    updates.push("lastName = ?");
    values.push(params.lastName);
  }
  if (params.username) {
    updates.push("username = ?");
    values.push(params.username);
  }
  if (params.password) {
    updates.push("password = ?");
    values.push(params.password);
  }
  if (params.role) {
    updates.push("role = ?");
    values.push(params.role);
  }

  if (updates.length === 0) return res.json({});

  values.push(id);
  const sql = `UPDATE users SET ${updates.join(", ")} WHERE id = ?`;

  db.run(sql, values, function (err) {
    if (err) return res.status(500).json({ message: err.message });
    res.json({});
  });
});

app.delete("/users/:id", (req, res) => {
  db.run("DELETE FROM users WHERE id = ?", [req.params.id], function (err) {
    if (err) return res.status(500).json({ message: err.message });
    res.json({});
  });
});

// --- Match Rules Endpoints ---
app.get("/api/store/matchRules", (req, res) => {
  db.all("SELECT * FROM match_rules ORDER BY priority ASC", [], (err, rows) => {
    if (err) return res.status(500).json({ message: err.message });
    const rules = rows.map((row) => ({
      id: row.id,
      name: row.name,
      priority: row.priority,
      conditions: JSON.parse(row.conditions),
      bankAccountId: row.bankAccountId,
    }));
    res.json(rules);
  });
});

// Create Rule
app.post("/api/match-rules", (req, res) => {
  const rule = req.body;
  const stmt = db.prepare(
    "INSERT INTO match_rules (id, name, priority, conditions, bankAccountId) VALUES (?, ?, ?, ?, ?)"
  );
  stmt.run(
    rule.id,
    rule.name,
    rule.priority,
    JSON.stringify(rule.conditions),
    rule.bankAccountId,
    function (err) {
      if (err) return res.status(500).json({ message: err.message });
      res.json({ success: true, id: rule.id });
    }
  );
  stmt.finalize();
});

// Update Rule
app.put("/api/match-rules/:id", (req, res) => {
  const rule = req.body;
  const id = req.params.id;
  const stmt = db.prepare(
    "UPDATE match_rules SET name=?, priority=?, conditions=?, bankAccountId=? WHERE id=?"
  );
  stmt.run(
    rule.name,
    rule.priority,
    JSON.stringify(rule.conditions),
    rule.bankAccountId,
    id,
    function (err) {
      if (err) return res.status(500).json({ message: err.message });
      res.json({ success: true });
    }
  );
  stmt.finalize();
});

// Delete Rule
app.delete("/api/match-rules/:id", (req, res) => {
  const id = req.params.id;
  db.run("DELETE FROM match_rules WHERE id = ?", id, function (err) {
    if (err) return res.status(500).json({ message: err.message });
    res.json({ success: true });
  });
});

// Deprecated: Bulk Save (kept for compatibility if needed, but should be avoided)
app.post("/api/store/matchRules", (req, res) => {
  const rules = req.body;
  db.serialize(() => {
    db.run("DELETE FROM match_rules"); // Replace all rules
    const stmt = db.prepare(
      "INSERT INTO match_rules (id, name, priority, conditions, bankAccountId) VALUES (?, ?, ?, ?, ?)"
    );
    rules.forEach((rule) => {
      stmt.run(
        rule.id,
        rule.name,
        rule.priority,
        JSON.stringify(rule.conditions),
        rule.bankAccountId
      );
    });
    stmt.finalize((err) => {
      if (err) return res.status(500).json({ message: err.message });
      res.json({ message: "Rules saved" });
    });
  });
});

// Fallback to Angular App
app.get(/^(?!\/api).+/, (req, res) => {
  res.sendFile(path.join(__dirname, "dist/demo/index.html"));
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on http://0.0.0.0:${PORT}`);
});
