using System.Net;
using System.Net.Mail;
using Microsoft.Extensions.Configuration;

namespace API.Services
{
    public interface IEmailService
    {
        Task<bool> SendVerificationEmailAsync(string email, string verificationToken, string username);
        Task<bool> SendPasswordResetEmailAsync(string email, string resetToken, string username);
    }

    public class EmailService : IEmailService
    {
        private readonly IConfiguration _config;
        private readonly string _smtpServer;
        private readonly int _smtpPort;
        private readonly string _smtpUsername;
        private readonly string _smtpPassword;
        private readonly string _fromEmail;
        private readonly string _fromName;

        public EmailService(IConfiguration config)
        {
            _config = config;
            _smtpServer = _config["EmailSettings:SmtpServer"] ?? "smtp.gmail.com";
            _smtpPort = int.Parse(_config["EmailSettings:SmtpPort"] ?? "587");
            _smtpUsername = _config["EmailSettings:SmtpUsername"] ?? "";
            _smtpPassword = _config["EmailSettings:SmtpPassword"] ?? "";
            _fromEmail = _config["EmailSettings:FromEmail"] ?? _smtpUsername;
            _fromName = _config["EmailSettings:FromName"] ?? "Dating App";
        }

        public async Task<bool> SendVerificationEmailAsync(string email, string verificationToken, string username)
        {
            try
            {
                if (string.IsNullOrEmpty(_smtpUsername) || string.IsNullOrEmpty(_smtpPassword))
                {
                    // Email service not configured, skip sending
                    return false;
                }

                var verificationUrl = $"{_config["AppSettings:BaseUrl"] ?? "https://localhost:4200"}/verify-email?token={WebUtility.UrlEncode(verificationToken)}&email={WebUtility.UrlEncode(email)}";

                var mailMessage = new MailMessage
                {
                    From = new MailAddress(_fromEmail, _fromName),
                    Subject = "Verify Your Email Address",
                    Body = $@"
                        <html>
                        <body style='font-family: Arial, sans-serif;'>
                            <h2>Email Verification</h2>
                            <p>Hello {username},</p>
                            <p>Thank you for signing up! Please verify your email address by clicking the link below:</p>
                            <p><a href='{verificationUrl}' style='background-color: #4CAF50; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; display: inline-block;'>Verify Email</a></p>
                            <p>Or copy and paste this URL into your browser:</p>
                            <p style='word-break: break-all;'>{verificationUrl}</p>
                            <p>This link will expire in 24 hours.</p>
                            <p>If you didn't create an account, please ignore this email.</p>
                            <br>
                            <p>Best regards,<br>Dating App Team</p>
                        </body>
                        </html>",
                    IsBodyHtml = true
                };

                mailMessage.To.Add(email);

                using var smtpClient = new SmtpClient(_smtpServer, _smtpPort)
                {
                    EnableSsl = true,
                    Credentials = new NetworkCredential(_smtpUsername, _smtpPassword),
                    DeliveryMethod = SmtpDeliveryMethod.Network
                };

                await smtpClient.SendMailAsync(mailMessage);
                return true;
            }
            catch (Exception ex)
            {
                // Log error (in production, use proper logging)
                Console.WriteLine($"Error sending email: {ex.Message}");
                return false;
            }
        }

        public async Task<bool> SendPasswordResetEmailAsync(string email, string resetToken, string username)
        {
            try
            {
                if (string.IsNullOrEmpty(_smtpUsername) || string.IsNullOrEmpty(_smtpPassword))
                {
                    // Email service not configured, skip sending
                    return false;
                }

                var resetUrl = $"{_config["AppSettings:BaseUrl"] ?? "https://localhost:4200"}/reset-password?token={WebUtility.UrlEncode(resetToken)}&email={WebUtility.UrlEncode(email)}";

                var mailMessage = new MailMessage
                {
                    From = new MailAddress(_fromEmail, _fromName),
                    Subject = "Reset Your Password",
                    Body = $@"
                        <html>
                        <body style='font-family: Arial, sans-serif;'>
                            <h2>Password Reset Request</h2>
                            <p>Hello {username},</p>
                            <p>You requested to reset your password. Click the link below to reset it:</p>
                            <p><a href='{resetUrl}' style='background-color: #4CAF50; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; display: inline-block;'>Reset Password</a></p>
                            <p>Or copy and paste this URL into your browser:</p>
                            <p style='word-break: break-all;'>{resetUrl}</p>
                            <p>This link will expire in 1 hour.</p>
                            <p>If you didn't request a password reset, please ignore this email.</p>
                            <br>
                            <p>Best regards,<br>Dating App Team</p>
                        </body>
                        </html>",
                    IsBodyHtml = true
                };

                mailMessage.To.Add(email);

                using var smtpClient = new SmtpClient(_smtpServer, _smtpPort)
                {
                    EnableSsl = true,
                    Credentials = new NetworkCredential(_smtpUsername, _smtpPassword),
                    DeliveryMethod = SmtpDeliveryMethod.Network
                };

                await smtpClient.SendMailAsync(mailMessage);
                return true;
            }
            catch (Exception ex)
            {
                // Log error (in production, use proper logging)
                Console.WriteLine($"Error sending password reset email: {ex.Message}");
                return false;
            }
        }
    }
}


