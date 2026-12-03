package com.narwal.learn.common.util;

import java.math.BigInteger;
import java.security.SecureRandom;

/**
 * ULID 实现：48 位毫秒时间戳 + 80 位随机数，Crockford Base32 编码为 26 字符。
 * 时间前缀保证字典序≈时间序，便于 outbox 扫描与日志检索。
 */
public final class Ulid {

    private static final char[] ENCODING = "0123456789ABCDEFGHJKMNPQRSTVWXYZ".toCharArray();
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final BigInteger MASK_31 = BigInteger.valueOf(31);

    private Ulid() {
    }

    public static String next() {
        long time = System.currentTimeMillis();
        char[] out = new char[26];
        for (int i = 9; i >= 0; i--) {
            out[i] = ENCODING[(int) (time & 31)];
            time >>>= 5;
        }
        byte[] random = new byte[10];
        RANDOM.nextBytes(random);
        BigInteger bits = new BigInteger(1, random);
        for (int i = 25; i >= 10; i--) {
            out[i] = ENCODING[bits.and(MASK_31).intValue()];
            bits = bits.shiftRight(5);
        }
        return new String(out);
    }

    public static String requestId() {
        return "req_" + next();
    }

    public static String eventId() {
        return next();
    }
}
