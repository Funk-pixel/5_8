from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import os
import re
import sqlite3
import threading
import webbrowser

ROOT = Path(__file__).resolve().parent
DB = ROOT / 'orders.sqlite3'
os.chdir(ROOT)
DB_LOCK = threading.Lock()

def connection():
    con = sqlite3.connect(DB, timeout=10)
    con.execute('PRAGMA foreign_keys = ON')
    return con

def init_db():
    with connection() as con:
        con.execute("""CREATE TABLE IF NOT EXISTS orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            customer TEXT NOT NULL,
            phone TEXT NOT NULL,
            address TEXT NOT NULL DEFAULT '',
            total REAL NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
        )""")
        con.execute("""CREATE TABLE IF NOT EXISTS order_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
            product_id TEXT NOT NULL,
            name TEXT NOT NULL,
            restaurant TEXT NOT NULL,
            price REAL NOT NULL,
            quantity INTEGER NOT NULL
        )""")

def product_catalog():
    partners = json.loads((ROOT / 'db' / 'partners.json').read_text(encoding='utf-8'))
    catalog = {}
    for partner in partners:
        for product in json.loads((ROOT / 'db' / partner['products']).read_text(encoding='utf-8')):
            catalog[(str(product['id']), partner['name'])] = product
    return catalog

class Handler(SimpleHTTPRequestHandler):
    def do_POST(self):
        if self.path != '/api/orders':
            return self.send_json(404, {'error': 'Не знайдено'})
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if size < 1 or size > 100000:
                return self.send_json(400, {'error': 'Невірний розмір запиту'})
            payload = json.loads(self.rfile.read(size).decode('utf-8'))
            if not isinstance(payload, dict):
                raise ValueError('Невірні дані замовлення')
            customer = str(payload.get('customer', '')).strip()
            phone = str(payload.get('phone', '')).strip()
            address = str(payload.get('address', '')).strip()
            items = payload.get('items')
            digits = re.sub(r'\D', '', phone)
            if not 1 <= len(customer) <= 80:
                raise ValueError('Вкажіть логін користувача')
            if not 9 <= len(digits) <= 15 or not re.fullmatch(r'[+\d\s()\-]+', phone):
                raise ValueError('Вкажіть коректний номер телефону')
            if len(address) > 250:
                raise ValueError('Адреса занадто довга')
            if not isinstance(items, list) or not 1 <= len(items) <= 100:
                raise ValueError('Кошик порожній або завеликий')
            catalog = product_catalog()
            rows = []
            total = 0
            for item in items:
                if not isinstance(item, dict):
                    raise ValueError('Невірні дані товару')
                product_id = str(item.get('id', ''))
                restaurant = str(item.get('restaurantName', ''))
                quantity = item.get('count')
                if type(quantity) is not int or not 1 <= quantity <= 1000:
                    raise ValueError('Невірна кількість товару')
                product = catalog.get((product_id, restaurant))
                if product is None:
                    raise ValueError('Товар відсутній у меню: ' + product_id)
                price = float(product['price'])
                total += round(price * quantity, 2)
                rows.append((product_id, product['name'], restaurant, price, quantity))
            with DB_LOCK:
                with connection() as con:
                    cur = con.execute('INSERT INTO orders (customer, phone, address, total) VALUES (?, ?, ?, ?)',
                                      (customer, phone, address, round(total, 2)))
                    order_id = cur.lastrowid
                    con.executemany("""INSERT INTO order_items
                        (order_id, product_id, name, restaurant, price, quantity)
                        VALUES (?, ?, ?, ?, ?, ?)""",
                        [(order_id, *row) for row in rows])
            return self.send_json(201, {'ok': True, 'order_id': order_id, 'total': round(total, 2)})
        except (ValueError, TypeError, KeyError, json.JSONDecodeError) as exc:
            return self.send_json(400, {'error': str(exc)})
        except (sqlite3.Error, OSError) as exc:
            print('Помилка збереження замовлення:', exc)
            return self.send_json(500, {'error': 'Не вдалося зберегти замовлення'})

    def send_json(self, status, data):
        body = json.dumps(data, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.startswith('/orders.sqlite3') or self.path.startswith('/orders.sqlite3-'):
            self.send_error(403)
            return
        return super().do_GET()

if __name__ == '__main__':
    init_db()
    with ThreadingHTTPServer(('127.0.0.1', 8765), Handler) as server:
        url = f'http://127.0.0.1:{server.server_port}/'
        print(f'Delivery Food: {url}', flush=True)
        print(f'База даних: {DB}', flush=True)
        print('Press Ctrl+C to stop.', flush=True)
        webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
