#!/usr/bin/env node
import { describeOldNode } from './managers/oldest-node.ts'

const oldNode = describeOldNode()

if (oldNode === null) {
  const { runCommand } = await import('./commands/commands.ts')
  await runCommand()
} else {
  console.error(
    `plutot cannot run: ${oldNode}. The project can stay on an older one: \`plutot check --node 20\` names it.`
  )
  process.exitCode = 1
}
