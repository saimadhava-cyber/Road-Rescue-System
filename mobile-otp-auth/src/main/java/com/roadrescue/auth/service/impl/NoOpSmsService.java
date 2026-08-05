package com.roadrescue.auth.service.impl;

import com.roadrescue.auth.service.SmsDeliveryException;
import com.roadrescue.auth.service.SmsService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;

/** No-op SMS service for dev — OTP already printed by InMemoryOtpServiceImpl. */
@Service
@Profile("dev")
public class NoOpSmsService implements SmsService {
    private static final Logger log = LoggerFactory.getLogger(NoOpSmsService.class);

    @Override
    public void sendOtp(String mobileNumber, String otp) throws SmsDeliveryException {
        log.info("[DEV] Skipping SMS send to {} – OTP: {}", mobileNumber, otp);
    }
}
