using System.Net;
using System.Net.Mail;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace API.Services
{
    public interface IEmailService
    {
        Task<bool> SendVerificationEmailAsync(string email, string verificationToken, string username, string verificationCode = null);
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

        public async Task<bool> SendVerificationEmailAsync(string email, string verificationToken, string username, string verificationCode = null)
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

                // Build verification code section for mobile users
                var codeSection = !string.IsNullOrEmpty(verificationCode) 
                    ? $@"
                        <div style='background-color: #f0f0f0; padding: 20px; border-radius: 10px; margin: 20px 0; text-align: center;'>
                            <p style='font-size: 14px; color: #666; margin-bottom: 10px;'>📱 <strong>Verifying on mobile?</strong> Enter this code in the app:</p>
                            <p style='font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #333; margin: 10px 0;'>{verificationCode}</p>
                            <p style='font-size: 12px; color: #888;'>This code expires in 24 hours</p>
                        </div>"
                    : "";

                var mailMessage = new MailMessage
                {
                    From = new MailAddress(_fromEmail, _fromName),
                    Subject = "Verify Your Email Address - Lumé",
                    Body = $@"
                        <html>
                        <body style='font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;'>
                            <div style='background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center;'>
                                <h1 style='color: white; margin: 0;'>✨ Lumé</h1>
                            </div>
                            <div style='padding: 30px;'>
                                <h2 style='color: #333;'>Verify Your Email Address</h2>
                                <p>Hello <strong>{username}</strong>,</p>
                                <p>Thank you for signing up for Lumé! Please verify your email address to get started.</p>
                                
                                {codeSection}
                                
                                <p style='margin-top: 20px;'>Or click the button below if you're on desktop:</p>
                                <p style='text-align: center;'>
                                    <a href='{verificationUrl}' style='background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 15px 30px; text-decoration: none; border-radius: 25px; display: inline-block; font-weight: bold;'>Verify Email</a>
                                </p>
                                
                                <p style='margin-top: 30px; font-size: 12px; color: #888;'>If the button doesn't work, copy and paste this URL:</p>
                                <p style='word-break: break-all; font-size: 11px; color: #aaa;'>{verificationUrl}</p>
                                
                                <hr style='margin: 30px 0; border: none; border-top: 1px solid #eee;'>
                                <p style='font-size: 12px; color: #888;'>If you didn't create an account, please ignore this email.</p>
                            </div>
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


