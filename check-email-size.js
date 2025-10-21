const { ImapFlow } = require("imapflow");

// ===== KIỂM TRA KÍCH THƯỚC EMAIL VÀ HEADERS =====
async function checkEmailSizeAndHeaders() {
  console.log('🧪 KIỂM TRA KÍCH THƯỚC EMAIL VÀ HEADERS');
  console.log('=====================================');
  
  const client = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { 
      user: "vandieu201262@gmail.com", 
      pass: "vhteouqivskfraqr" 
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

    // Tìm email Rumble gần nhất
    console.log(`🔍 Tìm email Rumble gần nhất...`);
    
    const allUids = await client.search({});
    console.log(`📧 Tìm thấy ${allUids.length} email trong INBOX`);

    if (allUids.length === 0) {
      console.log(`❌ Không có email nào trong INBOX`);
      return;
    }

    // Lấy 1 email gần nhất để kiểm tra
    const recentUids = allUids.slice(-1);
    console.log(`🔍 Kiểm tra email gần nhất để tìm Rumble email...`);

    let rumbleEmail = null;
    
    // Tìm email Rumble gần nhất
    for await (const msg of client.fetch(recentUids, {
      envelope: true,
      headers: ["Subject", "From", "Content-Length", "Message-ID"],
    })) {
      const subject = msg.envelope?.subject || '';
      const from = msg.envelope?.from || '';
      
      const isRumbleEmail = subject.toLowerCase().includes('rumble') || 
                           from.toString().toLowerCase().includes('rumble');
      
      if (isRumbleEmail) {
        console.log(`\n📧 Tìm thấy Rumble email UID ${msg.uid}:`);
        console.log(`   📝 Subject: "${subject}"`);
        console.log(`   👤 From: ${from}`);
        
        rumbleEmail = msg.uid;
        break;
      }
    }

    if (!rumbleEmail) {
      console.log(`❌ Không tìm thấy email Rumble nào`);
      return;
    }

    console.log(`\n🔍 Kiểm tra kích thước và headers của email UID ${rumbleEmail}...`);

    // Kiểm tra headers trước
    try {
      console.log(`\n📋 Kiểm tra headers...`);
      for await (const msg of client.fetch(rumbleEmail, { 
        headers: ["Subject", "From", "Content-Length", "Message-ID", "Date", "To"],
      })) {
        console.log(`📧 Headers của email UID ${msg.uid}:`);
        console.log(`   📝 Subject: ${msg.headers?.get('Subject') || 'N/A'}`);
        console.log(`   👤 From: ${msg.headers?.get('From') || 'N/A'}`);
        console.log(`   📬 To: ${msg.headers?.get('To') || 'N/A'}`);
        console.log(`   📅 Date: ${msg.headers?.get('Date') || 'N/A'}`);
        console.log(`   📏 Content-Length: ${msg.headers?.get('Content-Length') || 'N/A'}`);
        console.log(`   🆔 Message-ID: ${msg.headers?.get('Message-ID') || 'N/A'}`);
        
        // Kiểm tra kích thước
        const contentLength = msg.headers?.get('Content-Length');
        if (contentLength) {
          const sizeKB = parseInt(contentLength) / 1024;
          console.log(`   📊 Kích thước: ${sizeKB.toFixed(2)} KB`);
          
          if (sizeKB > 100) {
            console.log(`   ⚠️ Email rất lớn (${sizeKB.toFixed(2)} KB) - có thể gây timeout!`);
          }
        }
      }
    } catch (error) {
      console.log(`❌ Lỗi fetch headers: ${error.message}`);
    }

    // Thử fetch chỉ một phần nhỏ của body
    try {
      console.log(`\n🔍 Thử fetch chỉ envelope (không có body)...`);
      for await (const msg of client.fetch(rumbleEmail, { 
        envelope: true
      })) {
        console.log(`📧 Envelope của email UID ${msg.uid}:`);
        console.log(`   📝 Subject: ${msg.envelope?.subject || 'N/A'}`);
        console.log(`   👤 From: ${msg.envelope?.from || 'N/A'}`);
        console.log(`   📬 To: ${msg.envelope?.to || 'N/A'}`);
        console.log(`   📅 Date: ${msg.envelope?.date || 'N/A'}`);
        console.log(`   ✅ Fetch envelope thành công!`);
      }
    } catch (error) {
      console.log(`❌ Lỗi fetch envelope: ${error.message}`);
    }

    // Thử fetch body với timeout rất ngắn
    try {
      console.log(`\n🔍 Thử fetch body với timeout 2s...`);
      const fetchPromise = client.fetchOne(rumbleEmail, { 
        bodyText: true
      });
      
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Timeout after 2 seconds')), 2000);
      });
      
      const bodyMsg = await Promise.race([fetchPromise, timeoutPromise]);
      
      if (bodyMsg && bodyMsg.bodyText) {
        const content = bodyMsg.bodyText.toString();
        console.log(`📧 Fetch body thành công! Length: ${content.length}`);
        console.log(`📊 Kích thước: ${(content.length / 1024).toFixed(2)} KB`);
        
        // Tìm reset link
        const patterns = [
          /https:\/\/rumble\.com\/account\/services\?a=lostpw&amp;uid=\d+&amp;k=[a-zA-Z0-9]+/g,
          /https:\/\/rumble\.com\/account\/services\?a=lostpw&uid=\d+&k=[a-zA-Z0-9]+/g,
        ];
        
        for (let i = 0; i < patterns.length; i++) {
          const pattern = patterns[i];
          const matches = content.match(pattern);
          
          if (matches && matches.length > 0) {
            const resetLink = matches[0].replace(/&amp;/g, '&');
            console.log(`\n🎉 TÌM THẤY RESET LINK: ${resetLink}`);
            return resetLink;
          }
        }
        
        console.log(`❌ Không tìm thấy reset link`);
        
      } else {
        console.log(`❌ Không có bodyText`);
      }
      
    } catch (error) {
      console.log(`❌ Lỗi fetch body: ${error.message}`);
      
      if (error.message.includes('Timeout')) {
        console.log(`💡 Nguyên nhân: Email quá lớn, IMAP timeout khi fetch body`);
        console.log(`💡 Giải pháp: Cần sử dụng Gmail API hoặc fetch từng phần nhỏ`);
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

// Chạy test
if (require.main === module) {
  checkEmailSizeAndHeaders();
}

module.exports = { checkEmailSizeAndHeaders };
