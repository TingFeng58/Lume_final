using System.Net;
using System.Net.Mail;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace API.Services
{
    public interface IEmailService
    {
        Task<bool> SendVerificationEmailAsync(string email, string verificationToken, string username);
        Task<bool> SendPasswordResetEmailAsync(string email, string resetToken, string username);
        bool IsEmailConfigured();
    }

    public class EmailService : IEmailService
    {
        private readonly IConfiguration _config;
        private readonly ILogger<EmailService> _logger;
        private readonly string _smtpServer;
        private readonly int _smtpPort;
        private readonly string _smtpUsername;
        private readonly string _smtpPassword;
        private readonly string _fromEmail;
        private readonly string _fromName;

        public EmailService(IConfiguration config, ILogger<EmailService> logger)
        {
            _config = config;
            _logger = logger;
            
            // Check environment variables first, then fall back to configuration
            _smtpServer = Environment.GetEnvironmentVariable("SMTP_SERVER") 
                ?? _config["EmailSettings:SmtpServer"] 
                ?? "smtp.gmail.com";
            
            var smtpPortStr = Environment.GetEnvironmentVariable("SMTP_PORT") 
                ?? _config["EmailSettings:SmtpPort"] 
                ?? "587";
            _smtpPort = int.TryParse(smtpPortStr, out var port) ? port : 587;
            
            _smtpUsername = Environment.GetEnvironmentVariable("SMTP_USERNAME") 
                ?? _config["EmailSettings:SmtpUsername"] 
                ?? "";
            
            _smtpPassword = Environment.GetEnvironmentVariable("SMTP_PASSWORD") 
                ?? _config["EmailSettings:SmtpPassword"] 
                ?? "";
            
            _fromEmail = Environment.GetEnvironmentVariable("SMTP_FROM_EMAIL") 
                ?? _config["EmailSettings:FromEmail"] 
                ?? _smtpUsername;
            
            _fromName = Environment.GetEnvironmentVariable("SMTP_FROM_NAME") 
                ?? _config["EmailSettings:FromName"] 
                ?? "Dating App";
        }

        public bool IsEmailConfigured()
        {
            return !string.IsNullOrEmpty(_smtpUsername) && !string.IsNullOrEmpty(_smtpPassword);
        }

        public async Task<bool> SendVerificationEmailAsync(string email, string verificationToken, string username)
        {
            try
            {
                if (!IsEmailConfigured())
                {
                    _logger.LogWarning("Email service is not configured. SMTP credentials are missing.");
                    return false;
                }

                var baseUrl = Environment.GetEnvironmentVariable("APP_BASE_URL") 
                    ?? _config["AppSettings:BaseUrl"] 
                    ?? "https://localhost:4200";
                
                var verificationUrl = $"{baseUrl}/verify-email?token={WebUtility.UrlEncode(verificationToken)}&email={WebUtility.UrlEncode(email)}";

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
                    DeliveryMethod = SmtpDeliveryMethod.Network,
                    Timeout = 30000 // 30 seconds timeout
                };

                _logger.LogInformation($"Attempting to send verification email to {email} via {_smtpServer}:{_smtpPort}");
                await smtpClient.SendMailAsync(mailMessage);
                _logger.LogInformation($"Verification email sent successfully to {email}");
                return true;
            }
            catch (SmtpException ex)
            {
                _logger.LogError(ex, "SMTP error sending verification email to {Email}: {Message}", email, ex.Message);
                return false;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error sending verification email to {Email}: {Message}", email, ex.Message);
                return false;
            }
        }

        public async Task<bool> SendPasswordResetEmailAsync(string email, string resetToken, string username)
        {
            try
            {
                if (!IsEmailConfigured())
                {
                    _logger.LogWarning("Email service is not configured. SMTP credentials are missing.");
                    return false;
                }

                var baseUrl = Environment.GetEnvironmentVariable("APP_BASE_URL") 
                    ?? _config["AppSettings:BaseUrl"] 
                    ?? "https://localhost:4200";
                
                // resetToken is already URL-encoded from AccountController, so we use it directly
                // Email should be URL-encoded for the URL
                var encodedEmail = WebUtility.UrlEncode(email);
                var resetUrl = $"{baseUrl}/reset-password?token={resetToken}&email={encodedEmail}";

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
                    DeliveryMethod = SmtpDeliveryMethod.Network,
                    Timeout = 30000 // 30 seconds timeout
                };

                _logger.LogInformation($"Attempting to send password reset email to {email} via {_smtpServer}:{_smtpPort}");
                await smtpClient.SendMailAsync(mailMessage);
                _logger.LogInformation($"Password reset email sent successfully to {email}");
                return true;
            }
            catch (SmtpException ex)
            {
                _logger.LogError(ex, "SMTP error sending password reset email to {Email}: {Message}", email, ex.Message);
                return false;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error sending password reset email to {Email}: {Message}", email, ex.Message);
                return false;
            }
        }
    }
}


