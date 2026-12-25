# Zivon scanner relay: setup guide

The eSSL scanner can only talk plain HTTP, but the Zivon server (on Render) only accepts HTTPS.
This small program runs on the **studio PC** and passes the scanner's messages on to Zivon.
It is not the app. It uses almost no power or memory and starts by itself with Windows.

```
Scanner  --HTTP-->  Studio PC (this relay, port 4000)  --HTTPS-->  Zivon server (Render)
```

If the PC is off, the scanner keeps the scans stored and sends them when the PC is back
(confirm this on your first test, step 5 below).

## What you need
- The studio PC, on the same network (router/wifi) as the scanner.
- Internet on that PC.
- Admin rights on that PC (one "Yes" prompt during install).

## Part 1: Install on the studio PC
1. Copy the `zivon-scanner-relay` folder to the studio PC (USB stick or download) and **unzip it** if it is a zip.
2. Double-click **INSTALL.bat**. Click **Yes** on the permission prompt.
3. Wait until you see `OK: the relay is running.` If Node.js is missing, it downloads a private copy (about 30 MB).
4. Note the address it prints under "Enter these on the scanner", for example `192.168.1.25`.
5. Open a browser on that PC and go to `http://localhost:4000/status`. It should say "Zivon scanner relay is running".

Everything is installed to `C:\ZivonRelay`. Re-running INSTALL.bat is safe (it updates in place).

## Part 2: Give the PC a fixed address (do this once)
The scanner will remember the PC's address, so it must not change.
In your router's admin page, find the DHCP / "Address reservation" (or "static lease") setting
and reserve the PC's current IP for the PC. If you are unsure, ask whoever set up your router.

## Part 3: Point the scanner at the PC
On the eSSL MB160+ID: **Menu > Comm. > Cloud Server Setting** (the name can vary slightly):
- **Server address / Server mode**: the PC's address from step 4 (for example `192.168.1.25`)
- **Server port**: `4000`
- **Enable domain name**: off
- **HTTPS**: off
- Save and exit. The scanner and PC must be on the same network.

## Part 4: Register the scanner in Zivon
The server only accepts scanners whose serial number it knows.
1. On the scanner: **Menu > System Info > Device Info**, note the **Serial Number**.
2. In Zivon (staff site) go to **Settings** and add the device by that serial number.

## Part 5: First test
1. Scan a finger that is enrolled and mapped to a member.
2. On the PC, double-click **CHECK-STATUS.bat**. The last lines should show `POST /iclock/cdata -> 200`.
3. The visit should appear in Zivon under attendance within a minute.
4. Offline test: switch the PC off, scan, switch the PC on, and confirm the scan arrives.

Note: the Zivon server on Render's free plan sleeps when idle. The first scan after a quiet spell can
fail once with 503; the scanner retries on its own and it goes through. Moving Render to a paid plan removes this.

## Troubleshooting
- **CHECK-STATUS.bat says not answering**: run INSTALL.bat again.
- **Log shows nothing when scanning**: the scanner is not reaching the PC. Check the address and port on the scanner, that both are on the same network, and that the PC's IP did not change.
- **Log shows `-> 403` or `-> 404`**: the serial number is not registered in Zivon (Part 4).
- **Log shows `cloud unreachable`**: the PC has no internet, or Render is waking up. It retries by itself.
- Full log: `C:\ZivonRelay\relay.log`.

## Remove it
Double-click **UNINSTALL.bat**.
