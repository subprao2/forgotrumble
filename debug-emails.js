const { ImapFlow } = require("imapflow");

// ===== DEBUG EMAIL READER =====
async function debugAllEmails() {
  console.log('🔍 DEBUG EMAIL READER - XEM TẤT CẢ EMAIL');
  console.log('=========================================');
  
  const client = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { 
      user: "varaporn7821@gmail.com", 
      pass: "aowunhqklhmbzdlc" 
    },
    logger: false,  
  });

  try {
    console.log(`🔗 Đang kết nối Gmail IMAP...`);
    await client.connect();
    console.log(`✅ Kết nối Gmail IMAP thành công`);
    
    // Mở mailbox
    await client.mailboxOpen("INBOX");
    console.log(`✅ Mở INBOX thành công`);

    // Tìm tất cả email
    console.log(`🔍 Tìm tất cả email trong INBOX...`);
    const allUids = await client.search({});
    console.log(`📧 Tìm thấy ${allUids.length} email trong INBOX`);

    if (allUids.length === 0) {
      console.log(`❌ Không có email nào trong INBOX`);
      return;
    }

    // Lấy 10 email gần nhất để kiểm tra
    const recentUids = allUids.slice(-10);
    console.log(`🔍 Kiểm tra ${recentUids.length} email gần nhất:`);

    for await (const msg of client.fetch(recentUids, {
      envelope: true,
      headers: ["Subject", "Date", "From", "To", "Delivered-To"],
    })) {
      const uid = msg.uid;
      const subject = msg.envelope?.subject || '';
      const emailDate = msg.envelope?.date || '';
      const from = msg.envelope?.from || '';
      const to = msg.envelope?.to || '';
      
      console.log(`\n📧 EMAIL ${uid}:`);
      console.log(`   📝 Subject: "${subject}"`);
      console.log(`   📅 Date: ${emailDate}`);
      console.log(`   👤 From: ${from}`);
      console.log(`   📬 To: ${to}`);
      
      // Kiểm tra có phải email Rumble không
      const isRumbleEmail = subject.toLowerCase().includes('rumble') || 
                           from.toString().toLowerCase().includes('rumble');
      
      if (isRumbleEmail) {
        console.log(`   🎯 RUMBLE EMAIL: ✅ YES`);
        
        // Kiểm tra có phải reset password không
        const isResetEmail = subject.toLowerCase().includes('reset') ||
                            subject.toLowerCase().includes('password') ||
                            subject.toLowerCase().includes('forgot');
        
        if (isResetEmail) {
          console.log(`   🔐 RESET PASSWORD EMAIL: ✅ YES`);
        }
      } else {
        console.log(`   🎯 RUMBLE EMAIL: ❌ NO`);
      }
    }

    // Thử tìm email với pattern rộng hơn
    console.log(`\n🔍 TÌM KIẾM VỚI PATTERN RỘNG HƠN:`);
    
    const searchPatterns = [
      { name: "Subject contains 'rumble'", query: { header: ["Subject", "rumble"] } },
      { name: "From contains 'rumble'", query: { header: ["From", "rumble"] } },
      { name: "Subject contains 'reset'", query: { header: ["Subject", "reset"] } },
      { name: "Subject contains 'password'", query: { header: ["Subject", "password"] } },
    ];
    
    for (const pattern of searchPatterns) {
      try {
        const patternUids = await client.search(pattern.query);
        console.log(`🔍 ${pattern.name}: ${patternUids.length} email`);
        
        if (patternUids.length > 0) {
          console.log(`   📧 UIDs: ${patternUids.slice(0, 5).join(', ')}${patternUids.length > 5 ? '...' : ''}`);
        }
      } catch (error) {
        console.log(`⚠️ Lỗi với ${pattern.name}: ${error.message}`);
      }
    }

  } catch (error) {
    console.log(`💥 Lỗi: ${error.message}`);
  } finally {
    try {
      await client.logout();
    } catch (_) {}
  }
}

// Chạy debug
if (require.main === module) {
  debugAllEmails();
}

module.exports = { debugAllEmails };
