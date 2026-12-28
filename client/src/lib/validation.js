const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

function isValidEmail(email) {
  if (email === 'demo@vaultora.local') return true
  return EMAIL_PATTERN.test(email)
}

export function validateEmail(value) {
  const email = value.trim().toLowerCase()
  if (!email) return 'Email is required.'
  if (!isValidEmail(email)) return 'Enter a valid email address.'
  return ''
}

export function validateCategoryName(value) {
  const name = String(value ?? '').trim().replace(/\s+/g, ' ')
  if (!name) return 'Category name is required.'
  if (name.length > 60) return 'Category name must be 60 characters or fewer.'
  return ''
}

const AMOUNT_PATTERN = /^\d{1,12}(\.\d{1,2})?$/

export function validateTransaction(values) {
  const errors = {}

  if (!values.category_id) {
    errors.category_id = 'Select a category.'
  }

  const rawAmount = String(values.amount ?? '').trim()
  if (!rawAmount) {
    errors.amount = 'Amount is required.'
  } else if (!AMOUNT_PATTERN.test(rawAmount) || Number(rawAmount) <= 0) {
    errors.amount = 'Enter a positive amount with up to 2 decimal places.'
  }

  if (!values.transaction_date) {
    errors.transaction_date = 'Date is required.'
  }

  const description = String(values.description ?? '').trim()
  if (description.length > 255) {
    errors.description = 'Description must be 255 characters or fewer.'
  }

  return errors
}

export function validateBudget(values) {
  const errors = {}

  if (!values.category_id) {
    errors.category_id = 'Select an expense category.'
  }

  const rawLimit = String(values.amount_limit ?? '').trim()
  if (!rawLimit) {
    errors.amount_limit = 'Spending limit is required.'
  } else if (!AMOUNT_PATTERN.test(rawLimit) || Number(rawLimit) <= 0) {
    errors.amount_limit = 'Enter a positive limit with up to 2 decimal places.'
  }

  const month = Number(values.month)
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    errors.month = 'Select a valid month.'
  }

  const year = Number(values.year)
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    errors.year = 'Enter a year between 2000 and 2100.'
  }

  return errors
}

export function validateLogin(values) {
  const errors = {}
  const emailError = validateEmail(values.email)
  if (emailError) errors.email = emailError
  if (!values.password) errors.password = 'Password is required.'
  return errors
}

export function validateRegister(values) {
  const errors = {}
  const name = values.name.trim()

  if (!name) {
    errors.name = 'Name is required.'
  } else if (name.length > 120) {
    errors.name = 'Name must be 120 characters or fewer.'
  }

  const emailError = validateEmail(values.email)
  if (emailError) errors.email = emailError

  if (!values.password) {
    errors.password = 'Password is required.'
  } else if (values.password.length < 8) {
    errors.password = 'Password must be at least 8 characters.'
  } else if (values.password.length > 128) {
    errors.password = 'Password must be 128 characters or fewer.'
  }

  if (!values.confirmPassword) {
    errors.confirmPassword = 'Confirm your password.'
  } else if (values.password !== values.confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.'
  }

  return errors
}
