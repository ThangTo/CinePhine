import React, { useState, useEffect } from "react";
import { useVoice } from "contexts/VoiceContext";
import TimiOrb from "./TimiOrb";

// ====================================================================
// TIMI TOGGLE - Nút bật/tắt trợ lý giọng nói trên Header
// Quả cầu của Timi chính là núm gạt: tắt thì xám, bật thì trượt sang phải và sáng lên
// ====================================================================

const TimiToggle = () => {
  const { isEnabled, toggleVoice, isModelLoaded } = useVoice();
  const [showPromo, setShowPromo] = useState(false);
  const phase = !isEnabled ? "off" : isModelLoaded ? "idle" : "loading";

  // Hiển thị promo card mỗi khi load trang (nếu bề mặt Timi chưa được bật)
  useEffect(() => {
    const isPromoDismissed = localStorage.getItem("timiPromoDismissed");
    if (!isEnabled && isPromoDismissed !== "true") {
      // Delay nhỏ để tránh flash
      const timer = setTimeout(() => setShowPromo(true), 2000);
      return () => clearTimeout(timer);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleDismissPromo = () => {
    setShowPromo(false);
  };

  const handleGotIt = () => {
    localStorage.setItem("timiPromoDismissed", "true");
    setShowPromo(false);
  };

  const handleTryNow = () => {
    setShowPromo(false);
    toggleVoice(true);
  };

  return (
    <div className="relative">
      {/* ====== TOGGLE BUTTON ====== */}
      <button
        type="button"
        role="switch"
        aria-checked={isEnabled}
        aria-label="Trợ lý Timi"
        title={isEnabled ? "Tắt trợ lý Timi" : "Bật trợ lý Timi"}
        onClick={() => toggleVoice()}
        className={`relative block h-9 w-[78px] rounded-full text-[13px] font-semibold transition-colors duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryColor ${
          isEnabled ? "bg-primaryColor/20 text-primaryColor" : "bg-white/10 text-gray-300 hover:bg-white/[0.16] hover:text-white"
        }`}
      >
        <span className={`absolute left-1 top-1 transition-transform duration-300 ease-out ${isEnabled ? "translate-x-[42px]" : ""}`}>
          <TimiOrb phase={phase} size={28} />
        </span>
        <span className={`absolute inset-y-0 left-[38px] flex items-center transition-transform duration-300 ease-out ${isEnabled ? "-translate-x-[25px]" : ""}`}>
          Timi
        </span>
      </button>

      {/* ====== PROMO TOOLTIP CARD ====== */}
      {showPromo && (
        <div className="absolute top-full right-0 mt-3 z-[100002] animate-[fadeIn_0.4s_ease-out]">
          {/* Mũi tên chỉ lên (kết nối với button) */}
          <div className="absolute -top-2 right-6 w-4 h-4 bg-bgColor2 border-t border-l border-white/10 rotate-45 rounded-sm z-0" />

          {/* Main Card Container */}
          <div className="relative z-10 w-[300px] rounded-2xl border border-white/10 bg-bgColor2 p-4 pb-2 shadow-2xl shadow-black/60">
            <button
              type="button"
              onClick={handleDismissPromo}
              aria-label="Đóng"
              className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full text-xs text-gray-400 transition-colors hover:bg-white/10 hover:text-white"
            >
              <i className="fa-solid fa-xmark" />
            </button>

            <div>
              <div className="mb-3 flex items-center gap-3">
                <TimiOrb phase="idle" size={44} />
                <div>
                  <h3 className="text-base font-bold leading-snug text-gray-100">Trợ lý Timi</h3>
                  <p className="text-xs text-gray-400">Tính năng mới</p>
                </div>
              </div>

              <p className="mb-4 text-[13px] leading-relaxed text-gray-300">
                Chỉ cần nói để tìm phim, chuyển tập hay chỉnh âm lượng, không phải chạm vào chuột.
              </p>

              <div className="flex flex-col gap-1">
                <button
                  onClick={handleTryNow}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-primaryColor py-2.5 text-sm font-bold text-primaryColorButtonText transition-colors hover:bg-hoverPrimaryColor"
                >
                  <i className="fa-solid fa-microphone" />
                  Bật Timi
                </button>
                {/* Got it Button */}
                <button
                  onClick={handleGotIt}
                  className="w-full py-2 rounded-xl text-gray-400 hover:text-white hover:bg-white/5 transition-colors text-xs font-medium"
                >
                  Tôi đã biết
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TimiToggle;
