# Scary Monkey online server

Rooms by code, voice chat, VIP and staff codes, the privacy, rules and help pages, and a page for making codes on your PC. Free to run.

## Already have the server on Render?
1. In your GitHub repository choose Add file, Upload files. Drop in server.js, accounts.js, pages.js, owner.html, package.json and README.md, then Commit.
2. On Render open your service, choose Environment, and add one line: `CONTACT` with the email address players may write to. Everyone can see it on the help page.
3. Render updates by itself in a few minutes. Open https://monkeyhorrorbeta2-x7k2.onrender.com/status. It should end with "Codes and VIP: ready".
4. Open https://monkeyhorrorbeta2-x7k2.onrender.com/privacy and check that your email shows.

The address still has the old name in it. Leave it: the game looks for the server there.

## 1. The database (remembers VIPs, ranks and used codes)
1. Sign up at upstash.com and create a Redis database (free plan).
2. On its page, find REST API and copy UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN.

## 2. The code
On github.com, put server.js, accounts.js, pages.js, owner.html and package.json in a repository called `monkeyhorror-server`.
Never upload server-env.txt or your owner codes.

## 3. The server
1. On render.com choose New, Web Service, and pick the repository.
2. Name: `monkeyhorrorbeta2-x7k2`. Language: Node. Build Command: `npm install`. Start Command: `npm start`. Instance type: Free.
3. Under Environment add the three lines from server-env.txt, with your two Upstash values filled in, and `CONTACT` with your email.
4. Deploy, then open https://monkeyhorrorbeta2-x7k2.onrender.com/status. It should end with "Codes and VIP: ready".

## Making codes on your PC
1. In the headset, sign in with an owner code: lab computer, Codes.
2. Press Y, then Codes, then Use codes on my PC. It shows an 8 letter code.
3. On your PC open https://monkeyhorrorbeta2-x7k2.onrender.com/owner and type it in.
The PC stays signed in for 30 days. From there you can make codes, send announcements and take ranks away.

## Owner codes
Each owner code works for one account at a time. After reinstalling the game, type yours again and you are the owner on the new account.
