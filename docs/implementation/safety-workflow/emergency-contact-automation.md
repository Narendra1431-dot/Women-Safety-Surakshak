# Emergency Contact Automation

- `EmergencyContact` supports `isPrimary`, `isSecondary`, `callEnabled`, `smsEnabled`, `verified`, and `order`.
- `resolveOrderedSosContacts()` orders `Primary` first, `Secondary` second, then remaining verified personal contacts.
- `SafetyToolsScreens.tsx` (`EmergencyContactsScreen`) provides explicit `Set Primary` and `Set Secondary` actions.
