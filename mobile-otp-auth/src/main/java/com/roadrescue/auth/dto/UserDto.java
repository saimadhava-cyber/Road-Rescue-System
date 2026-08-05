package com.roadrescue.auth.dto;

public class UserDto {
    private String id;
    private String mobileNumber;
    private String createdAt;
    private String lastLogin;
    private String status;

    public UserDto() {}

    public UserDto(String id, String mobileNumber, String createdAt, String lastLogin, String status) {
        this.id = id;
        this.mobileNumber = mobileNumber;
        this.createdAt = createdAt;
        this.lastLogin = lastLogin;
        this.status = status;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getMobileNumber() { return mobileNumber; }
    public void setMobileNumber(String mobileNumber) { this.mobileNumber = mobileNumber; }
    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
    public String getLastLogin() { return lastLogin; }
    public void setLastLogin(String lastLogin) { this.lastLogin = lastLogin; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
}
