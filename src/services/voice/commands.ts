import { navigationRef } from '../../navigation/navigationRef';
import type { VoiceCommand } from '../../types/voice';

const defaultCommands: VoiceCommand[] = [
  { id: 'login', phrases: ['login', 'sign in', 'signin'], screen: 'Login' },
  { id: 'create-account', phrases: ['create account', 'create an account', 'register'], screen: 'CreateAccount' },
  { id: 'signup', phrases: ['sign up', 'signup'], screen: 'Signup' },
  { id: 'home', phrases: ['home', 'go home', 'dashboard', 'main menu'], screen: 'Home' },
  { id: 'settings', phrases: ['settings', 'open settings'], screen: 'Settings' },
  { id: 'emergency', phrases: ['emergency', 'help', 'sos'], screen: 'Emergency' },
  { id: 'contacts', phrases: ['contacts', 'my contacts', 'contact list'], screen: 'Contacts' },
  { id: 'ocr', phrases: ['ocr', 'read text', 'scan text'], screen: 'OCR' },
  { id: 'voice-test', phrases: ['voice test', 'speech to text', 'voice screen'], screen: 'VoiceTest' },
  { id: 'notifications', phrases: ['notifications', 'alerts', 'alert history'], screen: 'Notifications' },
  { id: 'admin', phrases: ['admin', 'admin dashboard'], screen: 'AdminDashboard' },
  { id: 'child-location', phrases: ['child location', 'where is my child', 'track child'], screen: 'ChildLocation' },
  { id: 'safe-zone', phrases: ['safe zone', 'create safe zone'], screen: 'CreateSafeZone' },
];

export class CommandRegistry {
  private commands: VoiceCommand[];

  constructor(extra?: VoiceCommand[]) {
    this.commands = [...defaultCommands];
    if (extra) this.commands.push(...extra);
  }

  register(cmd: VoiceCommand): void {
    this.commands.push(cmd);
  }

  registerMany(cmds: VoiceCommand[]): void {
    this.commands.push(...cmds);
  }

  match(text: string): VoiceCommand | null {
    const lower = text.toLowerCase().trim();
    let best: VoiceCommand | null = null;
    let bestLen = 0;

    for (const cmd of this.commands) {
      for (const phrase of cmd.phrases) {
        if (lower.includes(phrase.toLowerCase())) {
          if (phrase.length > bestLen) {
            best = cmd;
            bestLen = phrase.length;
          }
        }
      }
    }

    return best;
  }

  getAll(): VoiceCommand[] {
    return [...this.commands];
  }
}

export function executeCommand(cmd: VoiceCommand): boolean {
  if (navigationRef.isReady()) {
    navigationRef.navigate(cmd.screen as any);
    return true;
  }
  return false;
}
