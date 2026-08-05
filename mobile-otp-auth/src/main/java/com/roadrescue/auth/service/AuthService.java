package com.roadrescue.auth.service;

import com.roadrescue.auth.dto.AuthResponse;
import com.roadrescue.auth.dto.UserDto;
import com.roadrescue.auth.exception.*;
import com.roadrescue.auth.repository.UserRepository;
import com.roadrescue.auth.security.JwtTokenProvider;
import com.roadrescue.auth.util.OtpGenerator;
import org.springframework.stereotype.Service;

@Service
public class AuthService {

    private final OtpService otpService;
    private final UserRepository userRepository;
    private final JwtTokenProvider jwtTokenProvider;

    public AuthService(OtpService otpService, UserRepository userRepository, JwtTokenProvider jwtTokenProvider) {
        this.otpService = otpService;
        this.userRepository = userRepository;
        this.jwtTokenProvider = jwtTokenProvider;
    }

    /**
     * Trigger OTP generation and SMS delivery for the given mobile number.
     * Creates a user record on first successful verification.
     */
    public void sendOtp(String mobileNumber) {
        otpService.generateAndSendOtp(mobileNumber);
    }

    /**
     * Verify OTP, create user if needed, and return JWT tokens.
     */
    public AuthResponse verifyOtp(String mobileNumber, String otp) {
        if (!otpService.validateOtp(mobileNumber, otp)) {
            throw new InvalidOtpException("Invalid or expired OTP");
        }
        // Retrieve or create user
        var user = userRepository.findByMobileNumber(mobileNumber)
                .orElseGet(() -> userRepository.createUser(mobileNumber));
        // Update last login timestamp (implementation dependent)
        userRepository.updateLastLogin(user.getId());
        // Build DTO
        UserDto userDto = new UserDto(user.getId().toString(), user.getMobileNumber(),
                user.getCreatedAt().toString(), user.getLastLogin().toString(), user.getStatus());
        // Generate JWTs
        String accessToken = jwtTokenProvider.createAccessToken(userDto);
        String refreshToken = jwtTokenProvider.createRefreshToken(userDto);
        return new AuthResponse(accessToken, refreshToken, userDto);
    }
}
