import { describe, expect, it } from 'vitest'

import {
  validateCategoryName,
  validateEmail,
  validateLogin,
  validateRegister,
} from './validation'

describe('validateEmail', () => {
  it('rejects an empty email', () => {
    expect(validateEmail('')).toBe('Email is required.')
  })

  it('rejects an invalid email format', () => {
    expect(validateEmail('not-an-email')).toBe('Enter a valid email address.')
  })

  it('accepts a valid email', () => {
    expect(validateEmail('alice@example.com')).toBe('')
  })
})

describe('validateCategoryName', () => {
  it('requires a non-empty name', () => {
    expect(validateCategoryName('')).toBe('Category name is required.')
    expect(validateCategoryName('   ')).toBe('Category name is required.')
  })

  it('rejects a name longer than 60 characters', () => {
    expect(validateCategoryName('x'.repeat(61))).toBe(
      'Category name must be 60 characters or fewer.'
    )
  })

  it('accepts a valid name with extra spacing', () => {
    expect(validateCategoryName('  Coffee   shops  ')).toBe('')
  })
})

describe('validateLogin', () => {
  it('requires email and password', () => {
    expect(validateLogin({ email: '', password: '' })).toEqual({
      email: 'Email is required.',
      password: 'Password is required.',
    })
  })

  it('requires a valid email format', () => {
    expect(validateLogin({ email: 'bad', password: 'StrongPass123' })).toEqual({
      email: 'Enter a valid email address.',
    })
  })

  it('passes with valid credentials', () => {
    expect(validateLogin({ email: 'alice@example.com', password: 'StrongPass123' })).toEqual({})
  })
})

describe('validateRegister', () => {
  const valid = {
    name: 'Alice Kumar',
    email: 'alice@example.com',
    password: 'StrongPass123',
    confirmPassword: 'StrongPass123',
  }

  it('passes with valid values', () => {
    expect(validateRegister(valid)).toEqual({})
  })

  it('rejects a blank name', () => {
    expect(validateRegister({ ...valid, name: '   ' })).toEqual({ name: 'Name is required.' })
  })

  it('rejects a short password', () => {
    expect(validateRegister({ ...valid, password: 'short', confirmPassword: 'short' })).toEqual({
      password: 'Password must be at least 8 characters.',
    })
  })

  it('rejects mismatched passwords', () => {
    expect(
      validateRegister({ ...valid, confirmPassword: 'DifferentPass123' })
    ).toEqual({ confirmPassword: 'Passwords do not match.' })
  })

  it('requires password confirmation', () => {
    expect(validateRegister({ ...valid, confirmPassword: '' })).toEqual({
      confirmPassword: 'Confirm your password.',
    })
  })
})
