import { writeFileSync } from 'node:fs'

export const PROOF_VARIABLE = 'PLUTOT_PROOF'

export const leaveProof = () => {
  const file = process.env[PROOF_VARIABLE]

  if (file) {
    writeFileSync(file, '')
  }
}
