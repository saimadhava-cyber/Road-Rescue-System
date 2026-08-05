package com.roadrescue.auth.service.impl;

import com.roadrescue.auth.service.SmsDeliveryException;
import com.roadrescue.auth.service.SmsService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.context.annotation.Profile;
import org.springframework.web.client.RestTemplate;

@Service
@Profile("!dev")
public class Msg91SmsService implements SmsService {

    private final String apiKey;
    private final String senderId;
    private final String templateId;
    private final RestTemplate restTemplate = new RestTemplate();

    public Msg91SmsService(@Value("${msg91.api-key}") String apiKey,
                           @Value("${msg91.sender-id}") String senderId,
                           @Value("${msg91.template-id}") String templateId) {
        this.apiKey = apiKey;
        this.senderId = senderId;
        this.templateId = templateId;
    }

    @Override
    public void sendOtp(String mobileNumber, String otp) throws SmsDeliveryException {
        // Build MSG91 URL according to their HTTP API (simplified)
        String url = "https://api.msg91.com/api/v5/flow/" + templateId + "/otp";
        HttpHeaders headers = new HttpHeaders();
        headers.set("authkey", apiKey);
        headers.set("Content-Type", "application/json");
        String payload = "{\"mobile\": \"" + mobileNumber.replace("+", "") + "\", \"otp\": \"" + otp + "\", \"sender\": \"" + senderId + "\"}";
        HttpEntity<String> request = new HttpEntity<>(payload, headers);
        try {
            ResponseEntity<String> response = restTemplate.exchange(url, HttpMethod.POST, request, String.class);
            if (!response.getStatusCode().is2xxSuccessful()) {
                throw new SmsDeliveryException("MSG91 responded with status " + response.getStatusCode());
            }
        } catch (Exception ex) {
            throw new SmsDeliveryException("Failed to send OTP via MSG91", ex);
        }
    }
}
