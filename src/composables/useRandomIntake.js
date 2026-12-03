// c:\Users\james_ng2\Repositories\smile-wrapper\src\composables\useRandomIntake.js

export function useRandomIntake() {
  function randInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)]
  }

  function generateRandomData() {
    const firstNames = [
      'Wei',
      'Mei',
      'Ahmad',
      'Nurul',
      'Raj',
      'Priya',
      'James',
      'Sarah',
      'Li',
      'Aisha',
      'David',
      'Fatimah',
    ]
    const lastNames = [
      'Tan',
      'Lim',
      'Abdullah',
      'Singh',
      'Kumar',
      'Wong',
      'Lee',
      'Rahman',
      'Chen',
      'Smith',
      'Ng',
      'Hassan',
    ]

    // Age: 18-80
    const age = randInt(18, 80)

    return {
      full_name: `${pick(firstNames)} ${pick(lastNames)}`,
      age,
      sex: pick(['Male', 'Female', 'Other', 'Prefer not to say']),
    }
  }

  return { generateRandomData }
}
