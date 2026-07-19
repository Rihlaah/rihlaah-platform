export class OrganizationBusinessRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OrganizationBusinessRuleError';
  }
}
