const { confirmPassword } = require('./run-simple.js');

// ===== CONFIRM PASSWORD CHO EMAIL CỤ THỂ =====
async function confirmPasswordForEmail(email, resetLink) {
  console.log('🔐 CONFIRM PASSWORD TOOL');
  console.log('=======================');
  console.log(`📧 Email: ${email}`);
  console.log(`🔗 Reset Link: ${resetLink}`);
  
  try {
    const result = await confirmPassword(email, resetLink);
    
    if (result.success) {
      console.log(`\n🎉 THÀNH CÔNG!`);
      console.log(`✅ Email: ${result.email}`);
      console.log(`🔑 Mật khẩu mới: ${result.newPassword}`);
    } else {
      console.log(`\n❌ THẤT BẠI!`);
      console.log(`❌ Email: ${result.email}`);
      console.log(`💥 Lỗi: ${result.error}`);
    }
    
    return result;
  } catch (error) {
    console.log(`\n💥 LỖI TỔNG QUÁT: ${error.message}`);
    return { success: false, error: error.message };
  }
}

// ===== CHẠY CHƯƠNG TRÌNH =====
async function main() {
  const args = process.argv.slice(2);
  
  if (args.length < 2) {
    console.log('❌ THIẾU THAM SỐ!');
    console.log('📝 Cách sử dụng:');
    console.log('   node confirm-password.js "email@example.com" "https://rumble.com/account/services?a=lostpw&uid=XXXXX&k=XXXXX"');
    console.log('');
    console.log('📋 Ví dụ:');
    console.log('   node confirm-password.js "van.dieu201262+ouo47@gmail.com" "https://rumble.com/account/services?a=lostpw&uid=280323152&k=4mwaq81ws69esels"');
    process.exit(1);
  }
  
  const email = args[0];
  const resetLink = args[1];
  
  await confirmPasswordForEmail(email, resetLink);
}

// Chạy chương trình
if (require.main === module) {
  main();
}

module.exports = { confirmPasswordForEmail };
