import React from "react";
import { useTheme } from "contexts/ThemeContext";
import { FiSun, FiMoon } from "react-icons/fi";

/**
 * ThemeToggle - Component để bật/tắt theme (chỉ toggle, không chọn theme)
 * Việc chọn theme được quản lý ở admin settings
 */
const ThemeSelector = ({ className = "" }) => {
  const { serverTheme, isThemeEnabled, toggleTheme } = useTheme();

  // Không hiển thị nút nếu theme từ server là "default" (admin chọn default)
  if (serverTheme === "default") {
    return null;
  }

  return (
    <div className={`relative ${className}`}>
      <button
        onClick={toggleTheme}
        type="button"
        className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-gray-200 transition-colors duration-200 hover:bg-white/[0.18] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryColor"
        title={isThemeEnabled ? "Tắt theme" : "Bật theme"}
      >
        {isThemeEnabled ? <FiSun className="h-[18px] w-[18px]" /> : <FiMoon className="h-[18px] w-[18px]" />}
      </button>
    </div>
  );
};

export default ThemeSelector;
