using System.ComponentModel.DataAnnotations;

namespace API.DTOs
{
    public class CreateReportDto
    {
        [Required]
        public string ReportedUsername { get; set; }
        
        [Required]
        public string Reason { get; set; }
        
        public string Description { get; set; }
    }
}

