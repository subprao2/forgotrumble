const axios = require('axios');
const { getLatestVerificationCode, getResetPasswordLink } = require("./gmail-alias-code.js");

// ===== CẤU HÌNH =====
const CONFIG = {
  // Danh sách email cần reset password
  emails: [
    "va.ndieu2012.62+ph2ox@gmail.com",
    // Thêm email khác vào đây
    //vandieu201262@gmail.com|vhte ouqi vskf raqr
  ],
  //varaporn7821@gmail.com|aowu nhqk lhmb zdlc
  // Cấu hình Gmail
  gmail: {
    user: "wrutmphothisri@gmail.com",
    appPassword: "twbeaovibetypsgw", // App Password 16 ký tự
  },
  
  // Cấu hình đa luồng
  maxConcurrent: 3, // Số luồng chạy đồng thời tối đa
  delayBetweenRequests: 2000, // Delay giữa các request (ms)
  
  // Mật khẩu mới
  newPassword: "Admin@123!@#",
};

// ===== BƯỚC 1: GỬI REQUEST FORGOT PASSWORD =====
async function requestForgotPassword(email) {
  try {
    console.log(`🔄 [${email}] Bước 1: Gửi request forgot password...`);
    
    const formData = new FormData();
    formData.append('email', email);
    
    const response = await axios.post(
      'https://rumble.com/service.php?name=user.password_forgot',
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
          'Accept': '*/*',
          'Origin': 'https://auth.rumble.com',
          'Referer': 'https://auth.rumble.com/',
        },
        timeout: 30000,
      }
    );
    
    if (response.data?.data?.success) {
      console.log(`✅ [${email}] Request forgot password thành công`);
      return { success: true, email };
    } else {
      console.log(`❌ [${email}] Request forgot password thất bại:`, response.data);
      return { success: false, email, error: 'Request failed' };
    }
  } catch (error) {
    console.log(`❌ [${email}] Lỗi request forgot password:`, error.message);
    return { success: false, email, error: error.message };
  }
}

// ===== BƯỚC 2: LẤY RESET LINK TỪ EMAIL =====
async function getResetLinkFromEmail(email) {
  try {
    console.log(`📧 [${email}] Bước 2: Lấy reset link từ email...`);
    
    const resetLink = await getResetPasswordLink(email, {
      user: CONFIG.gmail.user,
      appPassword: CONFIG.gmail.appPassword,
      since: new Date(Date.now() - 5 * 60 * 1000).toISOString(), // 5 phút gần đây
    });
    
    if (resetLink) {
      console.log(`✅ [${email}] Tìm thấy reset link: ${resetLink}`);
      return { success: true, email, resetLink };
    } else {
      console.log(`❌ [${email}] Không tìm thấy reset link trong email`);
      return { success: false, email, error: 'No reset link found' };
    }
  } catch (error) {
    console.log(`❌ [${email}] Lỗi lấy reset link:`, error.message);
    return { success: false, email, error: error.message };
  }
}

// ===== BƯỚC 3: CONFIRM PASSWORD =====
async function confirmPassword(email, resetLink) {
  try {
    console.log(`🔐 [${email}] Bước 3: Confirm password mới...`);
    
    // Parse uid và k từ reset link
    const url = new URL(resetLink);
    const uid = url.searchParams.get('uid');
    const k = url.searchParams.get('k');
    
    if (!uid || !k) {
      throw new Error('Không thể parse uid hoặc k từ reset link');
    }
    
    const formData = new URLSearchParams();
    formData.append('new_password', CONFIG.newPassword);
    formData.append('confirm_new_password', CONFIG.newPassword);
    formData.append('update', 'Update');
    
    const response = await axios.post(resetLink, formData, {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Origin': 'https://rumble.com',
        'Referer': resetLink,
      },
      timeout: 30000,
    });
    
    console.log(`✅ [${email}] Confirm password thành công`);
    return { success: true, email, newPassword: CONFIG.newPassword };
  } catch (error) {
    console.log(`❌ [${email}] Lỗi confirm password:`, error.message);
    return { success: false, email, error: error.message };
  }
}

// ===== QUY TRÌNH HOÀN CHỈNH CHO 1 EMAIL =====
async function resetPasswordForEmail(email) {
  const startTime = Date.now();
  console.log(`\n🚀 BẮT ĐẦU RESET PASSWORD CHO: ${email}`);
  
  try {
    // Bước 1: Request forgot password
    const step1 = await requestForgotPassword(email);
    if (!step1.success) {
      return { email, success: false, error: step1.error, step: 1 };
    }
    
    // Đợi một chút để email được gửi
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    // Bước 2: Lấy reset link từ email
    const step2 = await getResetLinkFromEmail(email);
    if (!step2.success) {
      return { email, success: false, error: step2.error, step: 2 };
    }
    
    // Bước 3: Confirm password
    const step3 = await confirmPassword(email, step2.resetLink);
    if (!step3.success) {
      return { email, success: false, error: step3.error, step: 3 };
    }
    
    const duration = Date.now() - startTime;
    console.log(`🎉 [${email}] HOÀN THÀNH RESET PASSWORD trong ${duration}ms`);
    return { 
      email, 
      success: true, 
      newPassword: CONFIG.newPassword,
      duration 
    };
    
  } catch (error) {
    const duration = Date.now() - startTime;
    console.log(`💥 [${email}] LỖI TỔNG QUÁT: ${error.message} (${duration}ms)`);
    return { email, success: false, error: error.message, duration };
  }
}

// ===== HỆ THỐNG ĐA LUỒNG =====
async function runMultiThreadedReset() {
  console.log(`\n🔥 BẮT ĐẦU RESET PASSWORD ĐA LUỒNG`);
  console.log(`📊 Tổng số email: ${CONFIG.emails.length}`);
  console.log(`⚡ Số luồng đồng thời: ${CONFIG.maxConcurrent}`);
  console.log(`⏱️ Delay giữa requests: ${CONFIG.delayBetweenRequests}ms`);
  
  const results = [];
  const startTime = Date.now();
  
  // Chia email thành các batch để xử lý đồng thời
  for (let i = 0; i < CONFIG.emails.length; i += CONFIG.maxConcurrent) {
    const batch = CONFIG.emails.slice(i, i + CONFIG.maxConcurrent);
    console.log(`\n📦 Xử lý batch ${Math.floor(i / CONFIG.maxConcurrent) + 1}: ${batch.join(', ')}`);
    
    // Chạy đồng thời các email trong batch
    const batchPromises = batch.map(email => resetPasswordForEmail(email));
    const batchResults = await Promise.allSettled(batchPromises);
    
    // Xử lý kết quả batch
    batchResults.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        results.push(result.value);
      } else {
        results.push({
          email: batch[index],
          success: false,
          error: result.reason?.message || 'Unknown error'
        });
      }
    });
    
    // Delay giữa các batch (trừ batch cuối)
    if (i + CONFIG.maxConcurrent < CONFIG.emails.length) {
      console.log(`⏳ Đợi ${CONFIG.delayBetweenRequests}ms trước batch tiếp theo...`);
      await new Promise(resolve => setTimeout(resolve, CONFIG.delayBetweenRequests));
    }
  }
  
  const totalDuration = Date.now() - startTime;
  
  // ===== THỐNG KÊ KẾT QUẢ =====
  console.log(`\n📊 THỐNG KÊ KẾT QUẢ:`);
  console.log(`⏱️ Tổng thời gian: ${totalDuration}ms`);
  console.log(`✅ Thành công: ${results.filter(r => r.success).length}`);
  console.log(`❌ Thất bại: ${results.filter(r => !r.success).length}`);
  
  console.log(`\n📋 CHI TIẾT KẾT QUẢ:`);
  results.forEach((result, index) => {
    const status = result.success ? '✅' : '❌';
    const duration = result.duration ? ` (${result.duration}ms)` : '';
    console.log(`${index + 1}. ${status} ${result.email}${duration}`);
    if (!result.success) {
      console.log(`   Lỗi: ${result.error}`);
      if (result.step) {
        console.log(`   Bước lỗi: ${result.step}`);
      }
    } else {
      console.log(`   Mật khẩu mới: ${result.newPassword}`);
    }
  });
  
  return results;
}

// ===== CHẠY CHƯƠNG TRÌNH =====
async function main() {
  try {
    console.log('🚀 RUMBLE PASSWORD RESET TOOL - ĐA LUỒNG');
    console.log('=====================================');
    
    const results = await runMultiThreadedReset();
    
    console.log('\n🎯 HOÀN THÀNH!');
    return results;
  } catch (error) {
    console.error('💥 LỖI TỔNG QUÁT:', error);
    process.exit(1);
  }
}

// Chạy chương trình
if (require.main === module) {
  main();
}

module.exports = {
  requestForgotPassword,
  getResetLinkFromEmail,
  confirmPassword,
  resetPasswordForEmail,
  runMultiThreadedReset,
  CONFIG
};