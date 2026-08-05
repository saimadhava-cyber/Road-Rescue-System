package com.roadrescue.auth.service;

public interface SmsService {
    /**
     * Sends an OTP to the given mobile number.
     *
     * @param mobileNumber E.164 formatted number (e.g., +919876543210)
     * @param otp          6‑digit OTP string
     * @throws SmsDeliveryException if the SMS provider returns an error
     */
    void sendOtp(String mobileNumber, String otp) throws SmsDeliveryException;
}
