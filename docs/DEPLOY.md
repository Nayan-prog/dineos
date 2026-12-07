# Deploying DineOS (live demo, fresh empty database)

This sets up one Ubuntu server that runs everything: the API (Node, port 4000, only reachable through nginx), the web app, the platform panel and the uploaded pictures. Cloudflare sits in front. The database starts **empty** and is filled once with the demo restaurants.

| Address | What |
|---|---|
| https://dineos.scaleagee.com | product site (Apply, Find) |
| https://platform-dineos.scaleagee.com | our platform panel |
| https://demo-dineos.scaleagee.com | Spice Route (base theme) |
| https://xyz-dineos.scaleagee.com | Urban Tadka (modern theme) |
| https://testcafe-dineos.scaleagee.com | Brew & Bite (classic theme) |

Paths on the server: code in `/home/ubuntu/dineos`, pictures in `/home/ubuntu/dineos-uploads`, certificates in `/etc/ssl/dineos/`.

> Never run `pnpm db:reset`, `pnpm db:seed` or `pnpm demo:reset` on the server. They drop or load test data. On the server you only use `db:push` (on the empty database) and `demo:seed-prod` (once).

## 1. Cloudflare

1. DNS (all **proxied**, orange cloud), pointing at the server's public IP:
   `dineos`, `platform-dineos`, `demo-dineos`, `xyz-dineos`, `testcafe-dineos`.
   Restaurants created later in the panel get their record automatically when `CF_API_TOKEN`, `CF_ZONE_ID` and `DINEOS_SERVER_IP` are set (step 4). Without them, add the `<slug>-dineos` record by hand.
2. SSL/TLS mode: **Full (strict)**.
3. SSL/TLS → Origin Server → Create certificate for `*.scaleagee.com` and `scaleagee.com`. Keep the certificate and the private key for step 6.
4. Network: WebSockets **on** (the live screens use `/ws`).

## 2. Server packages (Ubuntu 22.04 or 24.04)

```bash
sudo apt update && sudo apt install -y nginx git curl
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
sudo corepack enable                      # provides pnpm (the version pinned in package.json)
node -v                                   # v22.x
```

Firewall: only 22, 80 and 443 open. Port 4000 must not be reachable from outside (the API listens on all interfaces; block it with the cloud provider's firewall or `sudo ufw allow OpenSSH && sudo ufw allow 'Nginx Full' && sudo ufw enable`).

## 3. Code

```bash
cd /home/ubuntu
git clone <repo url> dineos
cd dineos
git checkout main
pnpm install --frozen-lockfile
mkdir -p /home/ubuntu/dineos-uploads
```

## 4. Environment: `/home/ubuntu/dineos/.env`

```bash
openssl rand -hex 32     # run twice: one value for JWT_SECRET, a different one for PLATFORM_JWT_SECRET
```

```ini
DATABASE_URL=postgres://<user>:<password>@<host>:5432/<empty database>
NODE_ENV=production
PORT=4000
JWT_SECRET=<random value 1>
PLATFORM_JWT_SECRET=<random value 2, different>

TENANT_SUFFIX=-dineos.scaleagee.com
PRODUCT_HOST=dineos.scaleagee.com
PLATFORM_HOST=platform-dineos.scaleagee.com
PUBLIC_WEB_URL=https://demo-dineos.scaleagee.com
UPLOADS_DIR=/home/ubuntu/dineos-uploads

# first platform admin (used by demo:seed-prod): your own email and a strong password of at least 12 characters
PLATFORM_ADMIN_EMAIL=<you@yourdomain>
PLATFORM_ADMIN_PASSWORD=<strong password>

# live demo: every guest sign-in code is 123456 (the API prints a warning at startup). Remove for a real restaurant.
DEMO_OTP=1
# live demo, ONE switch: these restaurants and the product site show "Fill with demo data" on every form, the product site lists them,
# and the panel offers its read-only demo viewer. Remove the line (and restart the API) to switch all of it off.
DEMO_SLUGS=demo,xyz,testcafe
# the panel's public read-only account (its password is shown on the panel's sign-in page): NOT your admin email or password
PLATFORM_DEMO_EMAIL=demo@dineos.scaleagee.com
PLATFORM_DEMO_PASSWORD=<any 8+ characters, it is public>

# optional: automatic Cloudflare DNS for restaurants created in the panel
CF_ZONE_ID=
CF_API_TOKEN=
DINEOS_SERVER_IP=
```

```bash
chmod 600 /home/ubuntu/dineos/.env
```

With `NODE_ENV=production` the API refuses to start if `JWT_SECRET` or `PLATFORM_JWT_SECRET` is missing, shorter than 32 characters or a built-in / example value; the error names the variable.

Do **not** set `DEV_OTP` or `DEV_DEFAULT_SLUG` on the server (`DEV_OTP` is ignored when `NODE_ENV=production` anyway).

## 5. Database (empty) and demo data

```bash
cd /home/ubuntu/dineos
pnpm db:push                                   # creates the tables in the empty database
DEMO_SEED_CONFIRM=yes pnpm demo:seed-prod      # loads Spice Route, Urban Tadka, Brew & Bite and 5 sample requests (and the demo viewer)
pnpm platform:demo-viewer                      # (again any time) creates / updates the read-only panel account from PLATFORM_DEMO_*
```

`demo:seed-prod` refuses unless `DEMO_SEED_CONFIRM=yes` is set, refuses if the database already has any restaurant, platform admin or request, and never drops anything. The platform admin comes from `PLATFORM_ADMIN_EMAIL` / `PLATFORM_ADMIN_PASSWORD` (it refuses without them, or with a short password). The restaurant logins are the same as in `docs/LOCAL-DEMO.md` (for example `owner@spiceroute.in` / `demo12345`, waiters PIN 1111, chefs PIN 2222); they are public demo accounts.

### Demo mode (`DEMO_SLUGS`)

While `DEMO_SLUGS` is set:

- every form on those three restaurants (sign-in, guest sign-in, dishes, tables, staff, settings, website) and on the product site (Apply, Find) has a "Fill with demo data" link; people still press the form's own button. Restaurants created later in the panel are not in `DEMO_SLUGS` and never show it.
- https://dineos.scaleagee.com shows "Try the live demo": each restaurant's website, sign-in pages and a free table's QR link, and the panel.
- the panel's sign-in page shows "Try the panel (demo, read-only)", which fills only the `PLATFORM_DEMO_EMAIL` account. That account can open every page but every change answers 403 "Demo account is read-only"; it sees real applicants' and real restaurants' contact details masked, and the audit log without emails or IP addresses. The real admin's login is never shown or filled.
- applications sent with demo data carry a "Demo" badge in the panel (with a "Hide demo" filter) and are deleted after 24 hours, which frees their addresses.

Remove `DEMO_SLUGS` and restart the API to switch all of it off: no fill links, no demo section, no demo account (the viewer cannot sign in and its sessions stop working).

Table QR links are readable, for example https://demo-dineos.scaleagee.com/t/demo-t3.

## 6. Build the web app and the platform panel

```bash
cd /home/ubuntu/dineos
pnpm build                                     # apps/web/dist and apps/platform/dist
chmod o+x /home/ubuntu                         # nginx (www-data) must be able to reach the folders below
chmod -R o+rX /home/ubuntu/dineos/apps/web/dist /home/ubuntu/dineos/apps/platform/dist /home/ubuntu/dineos-uploads
```

## 7. API as a service

`/etc/systemd/system/dineos-api.service`:

```ini
[Unit]
Description=DineOS API
After=network.target

[Service]
User=ubuntu
WorkingDirectory=/home/ubuntu/dineos/apps/api
ExecStart=/usr/bin/pnpm start
Restart=always
RestartSec=3
# new picture folders must stay readable by nginx
UMask=0022

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now dineos-api
journalctl -u dineos-api -n 20 --no-pager      # expect "DineOS API on http://localhost:4000" and the DEMO_OTP warning
curl -s -H 'Host: demo-dineos.scaleagee.com' http://127.0.0.1:4000/api/tenant | head -c 120; echo
```

## 8. nginx and certificates

```bash
sudo mkdir -p /etc/ssl/dineos
sudo nano /etc/ssl/dineos/origin.pem          # paste the Cloudflare origin certificate
sudo nano /etc/ssl/dineos/origin.key          # paste its private key
sudo chmod 600 /etc/ssl/dineos/origin.key

sudo cp /home/ubuntu/dineos/deploy/nginx.conf /etc/nginx/sites-available/dineos
sudo ln -sf /etc/nginx/sites-available/dineos /etc/nginx/sites-enabled/dineos
sudo rm -f /etc/nginx/sites-enabled/default    # deploy/nginx.conf has its own default server
sudo nginx -t && sudo systemctl reload nginx
```

## 9. Check

- https://dineos.scaleagee.com and /apply open; https://dineos.scaleagee.com/find finds `demo`.
- https://platform-dineos.scaleagee.com: sign in with the admin from `.env`; five requests are listed.
- The three restaurant websites open, each in its own theme.
- https://demo-dineos.scaleagee.com/admin/login: `owner@spiceroute.in` / `demo12345` reaches the dashboard. The same login on xyz must fail.
- Open https://demo-dineos.scaleagee.com/t/demo-t3, sign in with any phone and code 123456, place an order; it appears for chef Ravi (`/staff`, 9812200001, PIN 2222) without a reload (this checks `/ws` through Cloudflare and nginx).
- Upload a logo in Settings and check it shows (this checks `/home/ubuntu/dineos-uploads` and its permissions).
- https://dineos.scaleagee.com shows "Try the live demo" with the three restaurants and the panel; their /admin/login and /staff pages show the "Fill as demo" links.
- https://platform-dineos.scaleagee.com/login: "Try the panel (demo, read-only)" signs in; the buttons are greyed out with "Demo account is read-only".
- https://some-unknown-dineos.scaleagee.com answers "not found" (only if a DNS record exists for it).

## Updating later

```bash
cd /home/ubuntu/dineos
git pull
pnpm install --frozen-lockfile
pnpm build
pnpm db:push            # read what it prints: --force applies changes without asking, including dropped columns
sudo systemctl restart dineos-api
```

## Starting the live demo over

There is no reset command for the server on purpose. To start over: back up if needed, empty the database yourself (for example drop and recreate it), then repeat step 5 and restart the API. Uploaded pictures in `/home/ubuntu/dineos-uploads` belong to restaurant ids and should be cleared at the same time.
