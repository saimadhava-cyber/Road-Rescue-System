package com.roadrescue.auth.service.impl;

import com.roadrescue.auth.exception.InvalidOtpException;
import com.roadrescue.auth.exception.OtpExpiredException;
import com.roadrescue.auth.exception.OtpNotFoundException;
import com.roadrescue.auth.exception.TooManyRequestsException;
import com.roadrescue.auth.service.OtpService;
import com.roadrescue.auth.util.OtpGenerator;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * In-memory OTP store for local development.
 * Active only with the "dev" Spring profile.
 * Replace with OtpServiceImpl (Redis-backed) in production.
 */
@Service
@Profile("dev")
public class InMemoryOtpServiceImpl implements OtpService {

    private static final Logger log = LoggerFactory.getLogger(InMemoryOtpServiceImpl.class);
    private static final int OTP_TTL_SECONDS = 300;
    private static final int MAX_ATTEMPTS = 5;

    record OtpEntry(String otp, Instant expiresAt, int attempts) {}

    private final Map<String, OtpEntry> store = new ConcurrentHashMap<>();

    @Override
    public void generateAndSendOtp(String mobileNumber) {
        String otp = OtpGenerator.generateOtp();
        store.put(mobileNumber, new OtpEntry(otp, Instant.now().plusSeconds(OTP_TTL_SECONDS), 0));
        // In dev mode – log OTP to console instead of sending SMS
        log.info(">>> [DEV MODE] OTP for {}: {} <<<", mobileNumber, otp);
    }

    @Override
    public boolean validateOtp(String mobileNumber, String otp) {
        OtpEntry entry = store.get(mobileNumber);
        if (entry == null) throw new OtpNotFoundException("No OTP found for " + mobileNumber);
        if (Instant.now().isAfter(entry.expiresAt())) {
            store.remove(mobileNumber);
            throw new OtpExpiredException("OTP has expired");
        }
        if (!entry.otp().equals(otp)) {
            int attempts = entry.attempts() + 1;
            if (attempts >= MAX_ATTEMPTS) {
                store.remove(mobileNumber);
                throw new TooManyRequestsException("Too many invalid attempts – request a new OTP");
            }
            store.put(mobileNumber, new OtpEntry(entry.otp(), entry.expiresAt(), attempts));
            return false;
        }
        store.remove(mobileNumber);
        return true;
    }
}
