/**
 * Idempotent demo-data seeder for Campus Connect.
 *
 * Creates 50 fictional students, one HOD for each configured department,
 * and ensures every department points to its matching HOD.
 *
 * Existing users are NOT overwritten. Re-running this script is safe.
 *
 * Usage (from backend folder):
 *   npm run seed-users
 *
 * Uses MONGO_URI from backend/.env.
 */
require('../src/config/env');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const { studentModel, hodModel } = require('../src/models/user.model');
const Department = require('../src/models/department.model');

const STUDENT_PASSWORD = 'Student@cc';
const HOD_PASSWORD = 'DepartmentHead@cc';
const BCRYPT_ROUNDS = 10;

const departments = [
  { branch: 'ECE', hodId: 'HOD-ECE-001', name: 'Dr. Ananya Rao', email: 'hod.ece@vsm.edu.in' },
  { branch: 'EEE', hodId: 'HOD-EEE-001', name: 'Dr. Kiran Kumar', email: 'hod.eee@vsm.edu.in' },
  { branch: 'MECH', hodId: 'HOD-MECH-001', name: 'Prof. Sandeep Varma', email: 'hod.mech@vsm.edu.in' },
  { branch: 'CIVIL', hodId: 'HOD-CIVIL-001', name: 'Dr. Lakshmi Devi', email: 'hod.civil@vsm.edu.in' },
  { branch: 'CSE', hodId: 'HOD-CSE-001', name: 'Dr. Arjun Prasad', email: 'hod.cse@vsm.edu.in' },
  { branch: 'CSD', hodId: 'HOD-CSD-001', name: 'Prof. Nisha Reddy', email: 'hod.csd@vsm.edu.in' },
  { branch: 'AIML', hodId: 'HOD-AIML-001', name: 'Dr. Rahul Teja', email: 'hod.aiml@vsm.edu.in' },
  { branch: 'DEGREE', hodId: 'HOD-DEGREE-001', name: 'Prof. Sravani Rao', email: 'hod.degree@vsm.edu.in' },
  { branch: 'INTER', hodId: 'HOD-INTER-001', name: 'Prof. Madhav Rao', email: 'hod.inter@vsm.edu.in' },
  { branch: 'DIPLOMA', hodId: 'HOD-DIPLOMA-001', name: 'Prof. Haritha Kumari', email: 'hod.diploma@vsm.edu.in' },
  { branch: 'MANAGEMENT', hodId: 'HOD-MGMT-001', name: 'Dr. Vivek Chandra', email: 'hod.management@vsm.edu.in' },
];

// Ten students per five larger branches, then distribute the remaining
// departments evenly. All records are fictional test identities.
const studentRows = [
  ['Aarav Kumar','ECE',2], ['Sravya Reddy','ECE',3], ['Vamsi Krishna','ECE',4], ['Keerthana Devi','ECE',1], ['Sai Charan','ECE',2],
  ['Bhavya Sri','EEE',2], ['Nikhil Varma','EEE',3], ['Harini Lakshmi','EEE',4], ['Pavan Teja','EEE',1], ['Divya Rani','EEE',2],
  ['Rohit Kumar','MECH',3], ['Anusha Priya','MECH',2], ['Manoj Sai','MECH',4], ['Kavya Sri','MECH',1], ['Tarun Kumar','MECH',2],
  ['Srinivas Rao','CIVIL',3], ['Mounika Reddy','CIVIL',2], ['Pradeep Kumar','CIVIL',4], ['Sushma Devi','CIVIL',1], ['Charan Teja','CIVIL',2],
  ['Aditya Varma','CSE',4], ['Pooja Reddy','CSE',3], ['Harsha Vardhan','CSE',2], ['Sneha Lakshmi','CSE',1], ['Abhinav Kumar','CSE',3],
  ['Tejaswi Rao','CSD',2], ['Karthik Sai','CSD',3], ['Meghana Sri','CSD',1], ['Rakesh Varma','CSD',4], ['Anjali Devi','CSD',2],
  ['Akash Kumar','AIML',3], ['Lahari Reddy','AIML',2], ['Sanjay Teja','AIML',4], ['Nandini Sri','AIML',1], ['Varun Krishna','AIML',2],
  ['Chandana Rao','DEGREE',1], ['Sumanth Kumar','DEGREE',2], ['Pranavi Devi','DEGREE',3],
  ['Sai Kiran','INTER',1], ['Deepika Sri','INTER',2], ['Abhishek Varma','INTER',1],
  ['Madhuri Reddy','DIPLOMA',2], ['Naveen Kumar','DIPLOMA',3], ['Sravani Devi','DIPLOMA',1],
  ['Rohit Chandra','MANAGEMENT',2], ['Pallavi Rao','MANAGEMENT',3], ['Gowtham Sai','MANAGEMENT',1],
  ['Keerthi Varma','CSE',2], ['Dinesh Kumar','ECE',3], ['Sahithi Reddy','AIML',2],
];

async function ensureHod(dept, passwordHash) {
  // Check both unique identifiers so an existing real account is never replaced.
  let hod = await hodModel.findOne({
    $or: [{ email: dept.email }, { hodId: dept.hodId }],
  });
  if (hod) {
    if (hod.branch !== dept.branch) {
      throw new Error(`Existing HOD ${dept.hodId}/${dept.email} is assigned to "${hod.branch}", not "${dept.branch}". Resolve this conflict manually.`);
    }
    return { hod, created: false };
  }

  hod = await hodModel.create({
    name: dept.name,
    hodId: dept.hodId,
    email: dept.email,
    password: passwordHash,
    branch: dept.branch,
  });
  return { hod, created: true };
}

async function ensureStudent(row, index, passwordHash) {
  const [name, branch, yearOfStudy] = row;
  const serial = String(index + 1).padStart(4, '0');
  const pinNo = `26VSMCC${serial}`;
  const email = `student${serial}@students.vsm.edu.in`;

  const existing = await studentModel.findOne({
    $or: [{ pinNo }, { email }],
  }).select('_id pinNo email');
  if (existing) return false;

  await studentModel.create({
    name,
    pinNo,
    email,
    password: passwordHash,
    branch,
    yearOfStudy,
  });
  return true;
}

async function main() {
  await mongoose.connect(require('../src/config/env').MONGO_URI, {
    serverSelectionTimeoutMS: 15000,
  });

  try {
    console.log(`Connected to MongoDB database: ${mongoose.connection.name}`);

    // Create indexes before writes; protects unique IDs/emails.
    await Promise.all([studentModel.init(), hodModel.init(), Department.init()]);

    const [studentHash, hodHash] = await Promise.all([
      bcrypt.hash(STUDENT_PASSWORD, BCRYPT_ROUNDS),
      bcrypt.hash(HOD_PASSWORD, BCRYPT_ROUNDS),
    ]);

    let hodCreated = 0;
    const hodByBranch = new Map();
    for (const dept of departments) {
      const result = await ensureHod(dept, hodHash);
      if (result.created) hodCreated += 1;
      hodByBranch.set(dept.branch, result.hod);
    }

    let departmentsCreated = 0;
    for (const dept of departments) {
      const hod = hodByBranch.get(dept.branch);
      const result = await Department.updateOne(
        { branchName: dept.branch },
        {
          $set: { hodRef: hod._id },
          $setOnInsert: {
            branchName: dept.branch,
            autoAssign: true,
            urgencyLevels: ['Low', 'Medium', 'High'],
            escalationDays: 7,
          },
        },
        { upsert: true, runValidators: true },
      );
      if (result.upsertedCount) departmentsCreated += 1;
    }

    let studentsCreated = 0;
    for (let i = 0; i < studentRows.length; i += 1) {
      if (await ensureStudent(studentRows[i], i, studentHash)) studentsCreated += 1;
    }

    console.log('\nSeed completed.');
    console.log(`HODs created: ${hodCreated}; already present: ${departments.length - hodCreated}`);
    console.log(`Departments created: ${departmentsCreated}; total configured: ${departments.length}`);
    console.log(`Students created: ${studentsCreated}; total in seed list: ${studentRows.length}`);
    console.log('\nDemo login passwords:');
    console.log(`Students: ${STUDENT_PASSWORD}`);
    console.log(`HODs: ${HOD_PASSWORD}`);
    console.log('\nStudent PIN range: 26VSMCC0001–26VSMCC0050');
    console.log('Student emails: student0001@students.vsm.edu.in through student0050@students.vsm.edu.in');
    console.log('HOD emails: hod.<department>@vsm.edu.in (see script for exact addresses).');
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error('\nSeed failed:', error.message);
    process.exitCode = 1;
    mongoose.disconnect().catch(() => {});
  });
}

module.exports = { departments, studentRows, main };
