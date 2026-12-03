package com.narwal.learn.common.util;

/** 脱敏工具（方案设计 11.2.4）：手机号只保留前 3 后 4，日志中禁止出现完整号码。 */
public final class Mask {

    private Mask() {
    }

    public static String phone(String phone) {
        if (phone == null || phone.length() < 7) {
            return "***";
        }
        return phone.substring(0, 3) + "****" + phone.substring(phone.length() - 4);
    }

    public static String name(String name) {
        if (name == null || name.isEmpty()) {
            return "*";
        }
        return name.charAt(0) + "**";
    }

    /** 日志用：任何疑似 11 位手机号替换为脱敏形式 */
    public static String scrub(String text) {
        if (text == null) {
            return null;
        }
        return text.replaceAll("(1[3-9]\\d)\\d{4}(\\d{4})", "$1****$2");
    }
}
