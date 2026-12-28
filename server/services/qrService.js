import QRCode from 'qrcode';

export const makeQr = async (payload) =>
  QRCode.toDataURL(JSON.stringify(payload), { width: 300 });