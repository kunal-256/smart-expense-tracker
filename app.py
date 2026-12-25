from flask import Flask, render_template, request, jsonify
import sqlite3
import threading
import webview
from werkzeug.serving import make_server
import os
import sys
import shutil
from pathlib import Path
from datetime import date

BASE_DIR = Path(__file__).resolve().parent
def resource_path(relative_path):
    base_path = Path(getattr(sys, "_MEIPASS", BASE_DIR))
    return base_path / relative_path

app = Flask(__name__,
            template_folder=str(resource_path("templates")),
            static_folder=str(resource_path("static")
            )
            )
if getattr(sys, "frozen",False):
    DATA_DIR = Path(os.environ.get("LOCALAPPDATA",Path.home()))
    DATA_DIR =DATA_DIR / "JamakhatExpenseTracker"
    DATA_DIR.mkdir(parents=True, exist_ok=True)

    DB_NAME= DATA_DIR / "expenses.db"
    old_db = BASE_DIR / "expenses.db"

    if not DB_NAME.exists() and old_db.exists():
        shutil.copy2(old_db, DB_NAME)
    else:
        DB_NAME = BASE_DIR / "expenses.db"


def get_db():
    conn = sqlite3.connect(DB_NAME)
    conn.row_factory = sqlite3.Row
    return conn


# Create table and upgrade an older database if needed
def init_db():
    conn = get_db()

    conn.execute("""
        CREATE TABLE IF NOT EXISTS expenses (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            amount REAL NOT NULL,
            category TEXT NOT NULL,
            expense_date TEXT NOT NULL,
            transaction_type TEXT NOT NULL DEFAULT 'expense'
        )
    """)

    columns = [
        row["name"]
        for row in conn.execute("PRAGMA table_info(expenses)").fetchall()
    ]

    if "transaction_type" not in columns:
        conn.execute("""
            ALTER TABLE expenses
            ADD COLUMN transaction_type TEXT NOT NULL DEFAULT 'expense'
        """)

    conn.commit()
    conn.close()


# Home page
@app.route("/")
def home():
    return render_template("index.html")


# Get transactions, optionally filtered by month
@app.route("/api/transactions", methods=["GET"])
def get_transactions():
    month = request.args.get("month", "").strip()

    conn = get_db()

    if month:
        transactions = conn.execute("""
            SELECT * FROM expenses
            WHERE substr(expense_date, 1, 7) = ?
            ORDER BY expense_date DESC, id DESC
        """, (month,)).fetchall()
    else:
        transactions = conn.execute("""
            SELECT * FROM expenses
            ORDER BY expense_date DESC, id DESC
        """).fetchall()

    conn.close()

    return jsonify([dict(row) for row in transactions])


# Validate transaction data
def validate_transaction(data):
    if not isinstance(data, dict):
        raise ValueError("Invalid transaction data")

    title = str(data.get("title", "")).strip()
    category = str(data.get("category", "")).strip()
    amount = data.get("amount")
    transaction_date = str(data.get("expense_date", "")).strip()
    transaction_type = str(data.get("transaction_type", "")).strip().lower()

    if not title or not category or amount is None or not transaction_date:
        raise ValueError("All fields are required")

    if transaction_type not in ("income", "expense"):
        raise ValueError("Choose Income or Expense")

    try:
        amount = float(amount)
        date.fromisoformat(transaction_date)

        if amount <= 0:
            raise ValueError("Amount must be greater than zero")

    except (TypeError, ValueError):
        raise ValueError("Enter a valid positive amount and date")

    return title, amount, category, transaction_date, transaction_type


# Add transaction
@app.route("/api/transactions", methods=["POST"])
def add_transaction():
    try:
        data = request.get_json(silent=True)
        values = validate_transaction(data)

        conn = get_db()
        conn.execute("""
            INSERT INTO expenses
            (title, amount, category, expense_date, transaction_type)
            VALUES (?, ?, ?, ?, ?)
        """, values)

        conn.commit()
        conn.close()

        return jsonify({"message": "Transaction added successfully"}), 201

    except ValueError as error:
        return jsonify({"error": str(error)}), 400


# Update transaction
@app.route("/api/transactions/<int:transaction_id>", methods=["PUT"])
def update_transaction(transaction_id):
    try:
        data = request.get_json(silent=True)
        values = validate_transaction(data)

        conn = get_db()

        cursor = conn.execute("""
            UPDATE expenses
            SET title = ?,
                amount = ?,
                category = ?,
                expense_date = ?,
                transaction_type = ?
            WHERE id = ?
        """, (*values, transaction_id))

        conn.commit()
        conn.close()

        if cursor.rowcount == 0:
            return jsonify({"error": "Transaction not found"}), 404

        return jsonify({"message": "Transaction updated successfully"})

    except ValueError as error:
        return jsonify({"error": str(error)}), 400


# Delete transaction
@app.route("/api/transactions/<int:transaction_id>", methods=["DELETE"])
def delete_transaction(transaction_id):
    conn = get_db()

    cursor = conn.execute(
        "DELETE FROM expenses WHERE id = ?",
        (transaction_id,)
    )

    conn.commit()
    conn.close()

    if cursor.rowcount == 0:
        return jsonify({"error": "Transaction not found"}), 404

    return jsonify({"message": "Transaction deleted successfully"})


if __name__ == "__main__":
    init_db()

    server = make_server("127.0.0.1", 5000, app)
    server_thread = threading.Thread(
        target= server.serve_forever,
        daemon= True
    )

    server_thread.start()

    window = webview.create_window(
        "Jamakhat - Expense Tracker",
        "http://127.0.0.1:5000",
        width=1200,
        height=800,
        min_size=(800 , 600),
        background_color="#0b1020"
    )

    webview.start()

    server.shutdown 