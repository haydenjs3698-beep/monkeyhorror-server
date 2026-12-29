// The pages the store asks for: privacy policy, rules, help. The contact address comes from the CONTACT line in Render, so it is never in this file.
const NAME = 'Scary Monkey', DATE = 'December 29, 2026';
const mail = String(process.env.CONTACT || '').replace(/[^\w.@+-]/g, '');
const contact = mail.includes('@') ? `<a href="mailto:${mail}">${mail}</a>` : '<b>(contact address not set yet)</b>';
const page = (title, body) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title === NAME ? NAME : title + " | " + NAME}</title><style>body{font:17px/1.6 system-ui,sans-serif;max-width:44rem;margin:0 auto;padding:2rem 1.2rem 4rem;background:#0e1316;color:#e6ebe8}h1{font-size:2rem;line-height:1.2;margin:1rem 0 .3rem}h2{font-size:1.2rem;margin:2rem 0 .4rem;color:#7fe3c0}a{color:#7fe3c0}nav a{margin-right:1.2rem}li{margin:.35rem 0}.d{color:#98a5a0}</style><nav><a href="/">Home</a><a href="/privacy">Privacy</a><a href="/rules">Rules</a><a href="/support">Help</a></nav><main><h1>${title}</h1>${body}</main></html>`;
const pages = {
  '/': [NAME, `<p>A free VR hide and seek horror game for Meta Quest. Move with your arms, hide from the monster, chop banana trees and dress up your ape with friends.</p><p>For ages 13 and up. It needs the internet to play with others.</p>`],
  '/privacy': ['Privacy policy', `<p class="d">Last changed ${DATE}. This covers the VR game ${NAME} and its online server.</p>
<h2>What we collect</h2><ul>
<li><b>An account number.</b> The game makes a random number and keeps it in its save file. The server only stores a scrambled version. It is not taken from your headset or your Meta account.</li>
<li><b>Your player name</b>, if you use a code, are given a rank, or are reported.</li>
<li><b>Rank, VIP and gifts</b> on your account.</li>
<li><b>Reports.</b> When a player reports another: both player names, the reported account number, the reason, the room code and the time.</li>
<li><b>Your internet address.</b> The server sees it while you are connected and uses it to stop spam. The game does not save it. Our hosting company may keep short technical logs.</li></ul>
<h2>Voice chat</h2><p>If you allow the microphone, your voice is sent live through our server to players near you in the same room. We never record or save it. You can turn the microphone off at any time, and mute anyone.</p>
<h2>What stays on your headset</h2><p>Your settings, items, bananas and levels are saved only on your headset. If you host a room and ban someone, their player name and account number are saved on your headset too.</p>
<h2>What we use it for</h2><p>Only to run the game: connecting players, remembering ranks and VIP, and keeping people safe. We don't sell data, show ads, or use trackers.</p>
<h2>Who else handles it</h2><p>The server runs on Render and the account list is kept in an Upstash database. They store it for us. We share data with nobody else unless the law makes us.</p>
<h2>How long we keep it</h2><p>Account data stays until you delete it. Only the newest 100 reports are kept, and older ones are removed by themselves.</p>
<h2>See, fix or delete your data</h2><p>In the game: at the lab computer choose How to play, then Privacy, then <b>Delete my account and everything I own</b>. That deletes your account and reports about you from the server, and your save from the headset, right away. A code you already used stays marked as used, with no name on it.</p><p>If you no longer have the game, or want to see or fix your data, write to ${contact}. We answer within 30 days.</p>
<h2>Children</h2><p>The game is for ages 13 and up. We don't knowingly collect data from anyone younger. If you think a younger child has played, write to us and we will delete the data.</p>
<h2>Safety and changes</h2><p>Everything sent to the server is encrypted on the way. If this policy changes, the new version and its date will be on this page.</p>
<h2>Contact</h2><p>${contact}</p>`],
  '/rules': ['Player rules', `<p class="d">Last changed ${DATE}. By playing online you agree to these rules.</p><ul>
<li>You must be 13 or older.</li><li>No bullying, threats, hate or slurs. No sexual talk.</li><li>Don't share private information, yours or anyone else's.</li><li>Don't cheat, spam, or try to break the game or server.</li><li>Don't pretend to be staff.</li></ul>
<h2>What happens</h2><p>Room hosts and staff can mute, time out, kick or ban. Reports are read by staff. Serious problems can also be reported to Meta from the headset's own menu.</p>
<h2>How to report someone</h2><p>Open the player list on the wall in the lobby, find their name and press Report. Press Mute to stop hearing them.</p>
<h2>In-game money</h2><p>Banana bucks and bananas are earned by playing. They can't be bought or turned into real money.</p>
<h2>The game</h2><p>It is free and offered as it is. We may change it or close the online server, and will give notice first. Meta's own terms also apply when you get the game from their store.</p>`],
  '/support': ['Help', `<p>Write to ${contact} and say what happened, your player name and your headset.</p>
<h2>Can't join a friend</h2><p>Both of you need the same version of the game. The first join of the day can take up to a minute while the server wakes up.</p>
<h2>Nobody can hear me</h2><p>In the headset: Settings, Privacy and safety, App permissions, Microphone, then allow ${NAME}. In the game, press the left stick in to turn your mic on.</p>
<h2>My hands sit in the wrong place</h2><p>At the lab computer open Settings and change the hand angle until it feels right.</p>
<h2>Delete my data</h2><p>Lab computer, How to play, Privacy. More is in the <a href="/privacy">privacy policy</a>.</p>`],
};
module.exports = url => { const p = pages[String(url).split('?')[0].replace(/(.)\/$/, '$1')]; return p ? page(...p) : null; };
