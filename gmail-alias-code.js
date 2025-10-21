// gmail-alias-code.cjs
// Export:
//   - getLatestVerificationCode(aliasEmail, opts)
//   - generateRandomAliases(baseEmail, count=10, opts)
//   - getResetPasswordLink(aliasEmail, opts) - Sử dụng node-imap
// Yêu cầu IMAP: bật IMAP + App Password 16 ký tự

const Imap = require('node-imap');
const crypto = require("crypto");

// ===== Helpers chung =====
function toGmailDate(d) {
  if (!d) return null;
  if (typeof d === "string") d = new Date(d);
  if (!(d instanceof Date) || isNaN(d.getTime())) return null;
  return d.toISOString().split("T")[0];
}

function parseEmailAddress(addr) {
  if (!addr) return null;
  const match = addr.match(/^(.+?)\s*<(.+?)>$/);
  return match ? { name: match[1].trim(), email: match[2].trim() } : { name: "", email: addr.trim() };
}

function extractCodeFromSubject(subject, pattern) {
  if (!subject || !pattern) return null;
  const match = subject.match(pattern);
  return match ? match[1] : null;
}

function extractCodeFromBody(body, pattern) {
  if (!body || !pattern) return null;
  const match = body.match(pattern);
  return match ? match[1] : null;
}

// ===== 1) LẤY VERIFICATION CODE TỪ EMAIL GẦN NHẤT =====
async function getLatestVerificationCode(aliasEmail, opts = {}) {
  if (!aliasEmail || !/@/.test(aliasEmail)) {
    throw new Error(
      "aliasEmail phải là địa chỉ email đầy đủ, ví dụ: name+label@gmail.com"
    );
  }
  const user = opts.user || process.env.GMAIL_USER;
  const appPassword = opts.appPassword || process.env.GMAIL_APP_PASSWORD;
  if (!user || !appPassword) {
    throw new Error(
      "Thiếu GMAIL_USER hoặc GMAIL_APP_PASSWORD (có thể truyền qua opts.user/opts.appPassword)."
    );
  }

  const since = opts.since || null;
  const mailbox = opts.mailbox || null;
  const limit = Math.max(1, Math.min(Number(opts.limit || 200), 1000));
  const pattern = opts.pattern || /\b(\d{6})\b/;

  const imap = new Imap({
    user: user,
    password: appPassword,
    host: 'imap.gmail.com',
    port: 993,
    tls: true,
    tlsOptions: { rejectUnauthorized: false }
  });

  return new Promise((resolve, reject) => {
    imap.once('ready', () => {
      console.log('✅ Kết nối IMAP thành công với node-imap');

      imap.openBox('INBOX', false, (err, box) => {
        if (err) {
          console.error('❌ Lỗi mở INBOX:', err);
          reject(err);
          return;
        }

        console.log('✅ Mở INBOX thành công');

        // Tìm email gần nhất
        const searchCriteria = ['ALL'];
        
        if (since) {
          searchCriteria.push('SINCE', new Date(since));
        }

        console.log('🔍 Tìm email gần nhất...');
        imap.search(searchCriteria, (err, results) => {
          if (err) {
            console.error('❌ Lỗi search:', err);
            reject(err);
            return;
          }

          console.log(`📧 Tìm thấy ${results.length} email`);

          if (results.length === 0) {
            console.log('❌ Không tìm thấy email nào');
            imap.end();
            resolve(null);
            return;
          }

          // Lấy email gần nhất
          const latestUid = results[results.length - 1];
          console.log(`🔍 Lấy email UID ${latestUid}`);

          // Fetch headers và body
          imap.fetch(latestUid, {
            bodies: 'HEADER.FIELDS (FROM TO SUBJECT DATE)',
            struct: true
          }).on('message', (msg, seqno) => {
            console.log(`📧 Headers fetch thành công!`);

            let headers = '';
            msg.on('body', (stream, info) => {
              stream.on('data', (chunk) => {
                headers += chunk.toString('utf8');
              });
              stream.on('end', () => {
                console.log(`📧 Headers: ${headers.substring(0, 200)}...`);
                
                // Tìm verification code trong subject
                const subjectMatch = headers.match(/Subject:\s*(.+)/i);
                if (subjectMatch) {
                  const subject = subjectMatch[1];
                  const code = extractCodeFromSubject(subject, pattern);
                  if (code) {
                    console.log(`✅ Tìm thấy verification code trong subject: ${code}`);
                    imap.end();
                    resolve(code);
                    return;
                  }
                }

                // Nếu không tìm thấy trong subject, fetch body
                console.log(`🔍 Không tìm thấy trong subject, thử fetch body...`);
                
                imap.fetch(latestUid, {
                  bodies: 'TEXT'
                }).on('message', (msg2, seqno2) => {
                  let body = '';
                  msg2.on('body', (stream2, info2) => {
                    stream2.on('data', (chunk2) => {
                      body += chunk2.toString('utf8');
                    });
                    stream2.on('end', () => {
                      console.log(`📧 Body length: ${body.length}`);
                      
                      const code = extractCodeFromBody(body, pattern);
                      if (code) {
                        console.log(`✅ Tìm thấy verification code trong body: ${code}`);
                        imap.end();
                        resolve(code);
                        return;
                      }

                      console.log(`❌ Không tìm thấy verification code`);
                      imap.end();
                      resolve(null);
                    });
                  });
                }).on('error', (err) => {
                  console.log(`⚠️ Body lỗi: ${err.message}`);
                  imap.end();
                  resolve(null);
                });
              });
            });
          }).on('error', (err) => {
            console.log(`⚠️ Headers lỗi: ${err.message}`);
            imap.end();
            resolve(null);
          });
        });
      });
    });

    imap.once('error', (err) => {
      console.error('❌ Lỗi IMAP:', err);
      reject(err);
    });

    imap.once('end', () => {
      console.log('🔚 Kết nối IMAP đã đóng');
    });

    imap.connect();
  });
}

// ===== 2) TẠO RANDOM ALIASES =====
function generateRandomAliases(baseEmail, count = 10, opts = {}) {
  if (!baseEmail || !/@/.test(baseEmail)) {
    throw new Error("baseEmail phải là địa chỉ email đầy đủ, ví dụ: name@gmail.com");
  }
  const [local, domain] = baseEmail.split("@");
  const prefix = opts.prefix || "";
  const suffix = opts.suffix || "";
  const length = Math.max(1, Math.min(Number(opts.length || 8), 20));
  
  const aliases = [];
  for (let i = 0; i < count; i++) {
    const random = crypto.randomBytes(length).toString("hex").substring(0, length);
    const alias = `${local}+${prefix}${random}${suffix}@${domain}`;
    aliases.push(alias);
  }
  return aliases;
}

// ===== 3) LẤY RESET PASSWORD LINK TỪ EMAIL RUMBLE =====
async function getResetPasswordLink(aliasEmail, opts = {}) {
  if (!aliasEmail || !/@/.test(aliasEmail)) {
    throw new Error(
      "aliasEmail phải là địa chỉ email đầy đủ, ví dụ: name+label@gmail.com"
    );
  }
  const user = opts.user || process.env.GMAIL_USER;
  const appPassword = opts.appPassword || process.env.GMAIL_APP_PASSWORD;
  if (!user || !appPassword) {
    throw new Error(
      "Thiếu GMAIL_USER hoặc GMAIL_APP_PASSWORD (có thể truyền qua opts.user/opts.appPassword)."
    );
  }

  const since = opts.since || null;

  const imap = new Imap({
    user: user,
    password: appPassword,
    host: 'imap.gmail.com',
    port: 993,
    tls: true,
    tlsOptions: { rejectUnauthorized: false }
  });

  return new Promise((resolve, reject) => {
    imap.once('ready', () => {
      console.log('✅ Kết nối IMAP thành công với node-imap');

      imap.openBox('INBOX', false, (err, box) => {
        if (err) {
          console.error('❌ Lỗi mở INBOX:', err);
          reject(err);
          return;
        }

        console.log('✅ Mở INBOX thành công');

        // Tìm email Rumble gần nhất
        const searchCriteria = [['FROM', 'support@rumble.com']];
        
        if (since) {
          searchCriteria.push(['SINCE', new Date(since)]);
        }

        console.log('🔍 Tìm email Rumble reset password...');
        imap.search(searchCriteria, (err, results) => {
          if (err) {
            console.error('❌ Lỗi search:', err);
            reject(err);
            return;
          }

          console.log(`📧 Tìm thấy ${results.length} email Rumble`);

          if (results.length === 0) {
            console.log('❌ Không tìm thấy email Rumble nào');
            imap.end();
            resolve(null);
            return;
          }

          // Lấy email gần nhất
          const latestUid = results[results.length - 1];
          console.log(`🔍 Lấy email UID ${latestUid}`);

          // Fetch body để tìm reset link
          console.log(`🔍 Đang fetch body email để tìm reset link...`);
          
          imap.fetch(latestUid, {
            bodies: 'TEXT'
          }).on('message', (msg, seqno) => {
            console.log(`📧 Body fetch thành công!`);

            msg.on('body', (stream, info) => {
              let buffer = '';
              stream.on('data', (chunk) => {
                buffer += chunk.toString('utf8');
              });
              stream.on('end', () => {
                console.log(`📧 Body length: ${buffer.length}`);
                
                // Tìm reset link trong body
                // Xử lý multiline với quoted-printable encoding
                // Trước tiên, loại bỏ các dấu = ở cuối dòng và xuống dòng
                const cleanedBuffer = buffer.replace(/=\r?\n/g, '').replace(/=\s*$/gm, '');
                
                // Pattern chính xác dựa trên cấu trúc email thực tế
                const resetLinkPattern = /https:\/\/rumble\.com\/account\/services\?a=3Dlostpw&uid=3D\d+&k=3D[a-zA-Z0-9]+/g;
                const matches = cleanedBuffer.match(resetLinkPattern);

                if (matches && matches.length > 0) {
                  // Decode URL encoding và fix format
                  const resetLink = matches[0]
                    .replace(/=3D/g, '=')
                    .replace(/&uid=3D/g, '&uid=')
                    .replace(/&k=3D/g, '&k=');
                  
                  console.log(`✅ Tìm thấy reset link: ${resetLink}`);
                  imap.end();
                  resolve(resetLink);
                  return;
                }

                // Pattern backup - tìm bất kỳ link nào chứa lostpw với uid và k
                const backupPattern = /https:\/\/rumble\.com\/account\/services\?a=3Dlostpw[^"'\s<>]*uid=3D\d+[^"'\s<>]*k=3D[a-zA-Z0-9]+/g;
                const backupMatches = cleanedBuffer.match(backupPattern);

                if (backupMatches && backupMatches.length > 0) {
                  const resetLink = backupMatches[0]
                    .replace(/=3D/g, '=')
                    .replace(/&uid=3D/g, '&uid=')
                    .replace(/&k=3D/g, '&k=');
                  
                  console.log(`✅ Tìm thấy reset link (backup): ${resetLink}`);
                  imap.end();
                  resolve(resetLink);
                  return;
                }

                // Pattern với HTML entities
                const htmlPattern = /https:\/\/rumble\.com\/account\/services\?a=3Dlostpw&amp;[^"'\s<>]+/g;
                const htmlMatches = buffer.match(htmlPattern);

                if (htmlMatches && htmlMatches.length > 0) {
                  const resetLink = htmlMatches[0]
                    .replace(/=3D/g, '=')
                    .replace(/&amp;/g, '&')
                    .replace(/&uid=3D/g, '&uid=')
                    .replace(/&k=3D/g, '&k=');
                  
                  console.log(`✅ Tìm thấy reset link (HTML): ${resetLink}`);
                  imap.end();
                  resolve(resetLink);
                  return;
                }

                console.log(`🔍 Sample content: ${buffer.substring(0, 500)}...`);
                console.log(`❌ Không tìm thấy reset link trong email`);
                imap.end();
                resolve(null);
              });
            });

            msg.once('end', () => {
              console.log(`✅ Message ${seqno} finished`);
            });
          }).on('error', (err) => {
            console.log(`⚠️ Body lỗi: ${err.message}`);
            imap.end();
            reject(err);
          }).once('end', () => {
            console.log(`✅ Fetch body hoàn thành`);
          });
        });
      });
    });

    imap.once('error', (err) => {
      console.error('❌ Lỗi IMAP:', err);
      reject(err);
    });

    imap.once('end', () => {
      console.log('🔚 Kết nối IMAP đã đóng');
    });

    imap.connect();
  });
}

module.exports = { getLatestVerificationCode, generateRandomAliases, getResetPasswordLink };

// ===== CLI test nhanh (tuỳ chọn) =====
if (require.main === module) {
  const args = process.argv.slice(2);
  if (args[0] === "--gen") {
    const baseEmail = args[1] || "test@gmail.com";
    const count = Number(args[2]) || 5;
    console.log("Generated aliases:", generateRandomAliases(baseEmail, count));
  } else if (args[0] === "--test") {
    const aliasEmail = args[1] || "test+label@gmail.com";
    const user = args[2] || process.env.GMAIL_USER;
    const appPassword = args[3] || process.env.GMAIL_APP_PASSWORD;
    if (!user || !appPassword) {
      console.error("Thiếu GMAIL_USER hoặc GMAIL_APP_PASSWORD");
      process.exit(1);
    }
    getLatestVerificationCode(aliasEmail, { user, appPassword })
      .then(code => console.log("Verification code:", code))
      .catch(console.error);
  } else if (args[0] === "--reset") {
    const aliasEmail = args[1] || "test+label@gmail.com";
    const user = args[2] || process.env.GMAIL_USER;
    const appPassword = args[3] || process.env.GMAIL_APP_PASSWORD;
    if (!user || !appPassword) {
      console.error("Thiếu GMAIL_USER hoặc GMAIL_APP_PASSWORD");
      process.exit(1);
    }
    getResetPasswordLink(aliasEmail, { user, appPassword })
      .then(link => console.log("Reset link:", link))
      .catch(console.error);
  } else {
    console.log("Usage:");
    console.log("  node gmail-alias-code.js --gen [baseEmail] [count]");
    console.log("  node gmail-alias-code.js --test [aliasEmail] [user] [appPassword]");
    console.log("  node gmail-alias-code.js --reset [aliasEmail] [user] [appPassword]");
  }
}
