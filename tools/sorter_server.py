"""Tab Sorter 拡張機能との受け渡し用サーバー（127.0.0.1 のみ）。

状態は $TAB_SORTER_DIR（既定は ~/.cache/chrome-tab-sorter）に置く。
cmd.json を置くと、次のポーリングで拡張機能に渡して消す。
拡張機能からの報告は report-<seq>-<op>.json に書く。
"""
import json
import os
from http.server import BaseHTTPRequestHandler, HTTPServer

D = os.environ.get('TAB_SORTER_DIR', os.path.expanduser('~/.cache/chrome-tab-sorter'))
os.makedirs(D, exist_ok=True)


class H(BaseHTTPRequestHandler):
    def _send(self, obj):
        b = json.dumps(obj).encode()
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        if self.path == '/cmd':
            p = os.path.join(D, 'cmd.json')
            if os.path.exists(p):
                cmd = json.load(open(p))
                os.remove(p)
                return self._send(cmd)
            return self._send({})
        self._send({'ok': True})

    def do_POST(self):
        n = int(self.headers.get('Content-Length', 0))
        data = json.loads(self.rfile.read(n) or b'{}')
        if self.path == '/hello':
            json.dump(data, open(os.path.join(D, 'hello.json'), 'w'))
        elif self.path == '/report':
            name = f"report-{data.get('seq')}-{data.get('op')}.json"
            json.dump(data, open(os.path.join(D, name), 'w'), ensure_ascii=False)
        self._send({'ok': True})

    def log_message(self, *a):
        pass


HTTPServer(('127.0.0.1', 8765), H).serve_forever()
