const steamUser = require('steam-user');
const steamTotp = require('steam-totp');
const keeprunning = require('./keeprunning.js');
const axios = require('axios');

const games = (process.env.games || '730')
  .split(',')
  .map(id => parseInt(id.trim(), 10))
  .filter(Boolean);

const discordWebhookURL = process.env.webhook;
const refreshToken = process.env.REFRESH_TOKEN ? process.env.REFRESH_TOKEN.trim() : '';
const accountsRaw = process.env.accounts ? process.env.accounts.trim() : '';

function sendWebhookMessage(message) {
  if (!discordWebhookURL) {
    console.log('No webhook URL specified. Skipping message sending.');
    return;
  }

  axios.post(discordWebhookURL, { content: message })
    .then(() => {
      console.log('Webhook message sent:', message);
    })
    .catch(error => {
      console.error('Error sending webhook message:', error.message);
    });
}

function attachEvents(user, label, onSuccess) {
  user.on('loggedOn', () => {
    if (user.steamID != null) {
      console.log(`Account ${label} connected.`);
      user.setPersona(steamUser.EPersonaState.Online);
      user.gamesPlayed(games);
      onSuccess();
    } else {
      console.log(`Error logging in to account ${label}`);
      sendWebhookMessage(`Error logging in to account ${label}`);
    }
  });

  user.on('error', err => {
    console.error(`Steam error (${label}):`, err);
    sendWebhookMessage(`Steam error (${label}): ${err.message || err}`);
  });
}

function startBot() {
  if (refreshToken) {
    const user = new steamUser();
    attachEvents(user, 'REFRESH_TOKEN', () => {
      sendWebhookMessage('Account connected via REFRESH_TOKEN.');
    });
    user.logOn({ refreshToken });
    return;
  }

  if (!accountsRaw) {
    console.error('Neither REFRESH_TOKEN nor accounts environment variable is set.');
    process.exit(1);
  }

  const accounts = accountsRaw.split(',').map(a => a.trim()).filter(Boolean);
  let connectedAccounts = 0;
  const totalAccounts = accounts.length;

  accounts.forEach(account => {
    const [username, password, sharedSecret] = account.split(':');
    const user = new steamUser();
    const logOnOptions = { accountName: username, password };

    if (sharedSecret) {
      logOnOptions.twoFactorCode = steamTotp.generateAuthCode(sharedSecret);
    }

    attachEvents(user, username, () => {
      connectedAccounts++;
      if (connectedAccounts === totalAccounts) {
        sendWebhookMessage('All accounts connected.');
      }
    });

    user.logOn(logOnOptions);
  });
}

startBot();
