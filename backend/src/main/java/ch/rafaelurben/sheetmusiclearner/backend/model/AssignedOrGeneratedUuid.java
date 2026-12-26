/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.model;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import org.hibernate.annotations.IdGeneratorType;

/**
 * Generates a random UUID when an entity's identifier is {@code null}, while preserving a
 * pre-assigned UUID (e.g. when restoring a deleted entity from Hibernate Envers history).
 */
@IdGeneratorType(AssignedOrGeneratedUuidGenerator.class)
@Retention(RetentionPolicy.RUNTIME)
@Target({ElementType.FIELD, ElementType.METHOD})
public @interface AssignedOrGeneratedUuid {}
