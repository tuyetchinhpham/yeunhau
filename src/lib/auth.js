import jwt from 'jsonwebtoken';
import cookie from 'cookie';

const SECRET = process.env.JWT_SECRET || 'fallback_secret';

export function signToken(payload) {
  return jwt.sign(payload, SECRET, { expiresIn: '7d' });
}

export function verifyToken(token) {
  try {
    return jwt.verify(token, SECRET);
  } catch (e) {
    return null;
  }
}

export function getUserFromRequest(req) {
  const cookieHeader = req.headers.get('cookie') || '';
  const cookies = cookie.parse(cookieHeader);
  const token = cookies.session;
  
  if (!token) return null;
  
  const decoded = verifyToken(token);
  if (!decoded) return null;

  const userKey = decoded.userKey;
  if (userKey === 'user1') {
    return {
      key: 'user1',
      name: process.env.USER1_NAME || 'Chingoaniu',
      email: process.env.USER1_EMAIL,
      telegramChatId: process.env.USER1_TELEGRAM_CHAT_ID,
      partnerKey: 'user2',
      partnerName: process.env.USER2_NAME || 'Mạnh đẹp trai',
      partnerEmail: process.env.USER2_EMAIL,
      partnerTelegramChatId: process.env.USER2_TELEGRAM_CHAT_ID,
    };
  } else if (userKey === 'user2') {
    return {
      key: 'user2',
      name: process.env.USER2_NAME || 'Mạnh đẹp trai',
      email: process.env.USER2_EMAIL,
      telegramChatId: process.env.USER2_TELEGRAM_CHAT_ID,
      partnerKey: 'user1',
      partnerName: process.env.USER1_NAME || 'Chingoaniu',
      partnerEmail: process.env.USER1_EMAIL,
      partnerTelegramChatId: process.env.USER1_TELEGRAM_CHAT_ID,
    };
  }
  return null;
}
