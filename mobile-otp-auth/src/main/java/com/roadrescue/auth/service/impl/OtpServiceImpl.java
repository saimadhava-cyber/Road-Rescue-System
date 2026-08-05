package com.roadrescue.auth.service.impl;

import com.roadrescue.auth.exception.OtpExpiredException;
import com.roadrescue.auth.exception.OtpNotFoundException;
import com.roadrescue.auth.exception.TooManyRequestsException;
import com.roadrescue.auth.service.OtpService;
import com.roadrescue.auth.service.SmsService;
import com.roadrescue.auth.util.OtpGenerator;
import com.roadrescue.auth.util.OtpInfo;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Service;
import java.time.Duration;
import java.time.Instant;

@Service
@Profile("!dev")
public class OtpServiceImpl implements OtpService {

    private final RedisTemplate<String, Object> redisTemplate;
    private final SmsService smsService;
    private final int otpTtlSeconds;
    private final int requestLimitPerHour;
    private final int cooldownSeconds;

    public OtpServiceImpl(RedisTemplate<String, Object> redisTemplate,
                         SmsService smsService,
                         @Value("${otp.ttl-seconds:300}") int otpTtlSeconds,
                         @Value("${otp.request-limit-per-hour:3}") int requestLimitPerHour,
                         @Value("${otp.cooldown-seconds:30}") int cooldownSeconds) {
        this.redisTemplate = redisTemplate;
        this.smsService = smsService;
        this.otpTtlSeconds = otpTtlSeconds;
        this.requestLimitPerHour = requestLimitPerHour;
        this.cooldownSeconds = cooldownSeconds;
    }

    private String otpKey(String mobile) {
        return "otp:" + mobile;
    }

    private String requestCounterKey(String mobile) {
        return "otp:req:" + mobile;
    }

    @Override
    public void generateAndSendOtp(String mobileNumber) {
        // Rate limiting per hour
        String counterKey = requestCounterKey(mobileNumber);
        Integer count = (Integer) redisTemplate.opsForValue().get(counterKey);
        if (count != null && count >= requestLimitPerHour) {
            throw new TooManyRequestsException("OTP request limit exceeded for this hour");
        }
        // Cooldown enforcement
        if (redisTemplate.hasKey(otpKey(mobileNumber))) {
            Long ttl = redisTemplate.getExpire(otpKey(mobileNumber));
            if (ttl != null && ttl > otpTtlSeconds - cooldownSeconds) {
                throw new TooManyRequestsException("Please wait before requesting a new OTP");
            }
        }
        // Generate OTP
        String otp = OtpGenerator.generateOtp();
        OtpInfo info = new OtpInfo(otp, 0, Instant.now());
        redisTemplate.opsForValue().set(otpKey(mobileNumber), info, Duration.ofSeconds(otpTtlSeconds));
        // Increment request counter with 1‑hour TTL
        redisTemplate.opsForValue().increment(counterKey);
        redisTemplate.expire(counterKey, Duration.ofHours(1));
        // Send SMS
        smsService.sendOtp(mobileNumber, otp);
    }

    @Override
    public boolean validateOtp(String mobileNumber, String otp) {
        String key = otpKey(mobileNumber);
        OtpInfo info = (OtpInfo) redisTemplate.opsForValue().get(key);
        if (info == null) {
            throw new OtpNotFoundException("No OTP found for this number");
        }
        // Expiration check (Redis TTL already handles, but double‑check for safety)
        if (Instant.now().isAfter(info.getCreatedAt().plusSeconds(otpTtlSeconds))) {
            redisTemplate.delete(key);
            throw new OtpExpiredException("OTP has expired");
        }
        if (!info.getOtp().equals(otp)) {
            // Increment attempts
            info.setAttempts(info.getAttempts() + 1);
            Long remainingTtl = redisTemplate.getExpire(key);
            long ttl = (remainingTtl != null && remainingTtl > 0) ? remainingTtl : otpTtlSeconds;
            redisTemplate.opsForValue().set(key, info, Duration.ofSeconds(ttl));
            if (info.getAttempts() >= 5) {
                redisTemplate.delete(key);
                throw new TooManyRequestsException("Maximum OTP verification attempts exceeded");
            }
            return false;
        }
        // Successful verification – delete the OTP
        redisTemplate.delete(key);
        return true;
    }
}
