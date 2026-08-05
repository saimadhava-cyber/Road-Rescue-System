package com.roadrescue.auth.service;

public interface OtpService {
    /**
     * Generate a fresh OTP, store it in Redis and dispatch via SMS.
     */
    void generateAndSendOtp(String mobileNumber);

    /**
     * Validate an OTP provided by the user.
     * @return true if valid, otherwise false (or throws specific exception)
     */
    boolean validateOtp(String mobileNumber, String otp);
}
