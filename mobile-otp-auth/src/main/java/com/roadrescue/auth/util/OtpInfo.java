package com.roadrescue.auth.util;

import java.time.Instant;

public class OtpInfo {
    private String otp;
    private int attempts;
    private Instant createdAt;

    public OtpInfo() {}

    public OtpInfo(String otp, int attempts, Instant createdAt) {
        this.otp = otp;
        this.attempts = attempts;
        this.createdAt = createdAt;
    }

    public String getOtp() { return otp; }
    public void setOtp(String otp) { this.otp = otp; }
    public int getAttempts() { return attempts; }
    public void setAttempts(int attempts) { this.attempts = attempts; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
