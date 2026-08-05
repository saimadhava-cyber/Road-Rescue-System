package com.roadrescue.auth.repository;

import com.roadrescue.auth.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface UserRepository extends JpaRepository<User, UUID> {

    Optional<User> findByMobileNumber(String mobileNumber);

    default User createUser(String mobileNumber) {
        User user = new User(mobileNumber);
        return save(user);
    }

    @Modifying
    @Transactional
    @Query("UPDATE User u SET u.lastLogin = :lastLogin WHERE u.id = :id")
    void updateLastLogin(UUID id, Instant lastLogin);

    default void updateLastLogin(UUID id) {
        updateLastLogin(id, Instant.now());
    }
}
