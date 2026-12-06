// Facts about the college. Used by the FAQ text AND by the chatbot's safety checks,
// so a phone number or email can only ever appear in ONE place. Edit here, then redeploy.
const info = {
  collegeName: 'V.S.M. College of Engineering',
  systemName: 'Campus Connect',
  address: 'Main Road, Ramachandrapuram - 533255, East Godavari, Andhra Pradesh, India',
  hours: '9 AM to 5 PM',
  phone: '7729972264',
  email: 'principal@vsm.edu.in',
  departments: ['ECE', 'EEE', 'MECH', 'CIVIL', 'CSE', 'CSD', 'AIML', 'DEGREE', 'INTER', 'DIPLOMA', 'MANAGEMENT'],
};

// The block of text that replaces {{CONTACT}} in faq.md and is shown when the bot cannot help.
const contactBlock =
  `${info.collegeName} office, ${info.address}. ` +
  `Office hours: ${info.hours}. Phone: ${info.phone}. Email: ${info.email}.`;

module.exports = { ...info, contactBlock };
