export async function sendOrganizerActivationEmail(
  email: string,
  firstName: string,
): Promise<void> {
  const emailResponse = await fetch('/api/auth/send-organizer-activation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      firstName: firstName || 'Beste gebruiker',
    }),
  });
  if (!emailResponse.ok) {
    const errorData = await emailResponse.json();
    console.error('Failed to send activation email:', errorData.error);
  }
}
