import { mortgageSchedule } from './mortgage.js'

export function hasOwnership(residence) {
  const { deposit, purchasePrice, ownership } = residence ?? {}
  const mine = ownership?.myDeposit
  return typeof mine === 'number' && mine >= 0 && deposit > 0 && mine <= deposit && deposit < purchasePrice
}

export const capitalRepaid = (residence, balance) => {
  const loan = residence.purchasePrice - residence.deposit
  return Math.min(Math.max(loan - balance, 0), loan)
}

// Your part of the home's equity (value minus mortgage), from 0 to 1, when `balance` is
// still owed. Shares follow the money paid in, and all mortgage capital counts as paid by
// you. This is the only place that sets the rule, so change it here if the agreement
// differs. Without ownership details the whole home counts as yours.
export function ownershipShare(residence, balance) {
  if (!hasOwnership(residence)) return 1
  const repaid = capitalRepaid(residence, balance)
  return (residence.ownership.myDeposit + repaid) / (residence.deposit + repaid)
}

// The share in a past 'YYYY-MM' month whose balance was not recorded, from the schedule.
export function scheduledShare(residence, month) {
  const loan = residence.purchasePrice - residence.deposit
  return ownershipShare(residence, mortgageSchedule(residence, month)?.outstandingBalance ?? loan)
}

export const fmtShare = (share) =>
  (share * 100).toLocaleString('en-GB', { maximumFractionDigits: 1 }) + '%'
