'use client'

import { useState } from 'react'
import { DEFAULT_COURSE_COLOR } from '@/lib/types'
import type { SchoolOption } from '@/lib/data/courses'
import s from './courses.module.css'
import CourseDialog, { NEW_SCHOOL, emptyMeeting } from './course-dialog'

export default function AddCourse({ schools }: { schools: SchoolOption[] }) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <button
        type="button"
        className={`${s.uploadBtn} ${s.uploadBtnPrimary}`}
        onClick={() => setOpen(true)}
      >
        + Add course
      </button>

      {open && (
        <CourseDialog
          mode="add"
          schools={schools}
          initial={{
            schoolId: schools.length > 0 ? schools[0].school_id : NEW_SCHOOL,
            newSchool: '',
            name: '',
            startDate: '',
            endDate: '',
            color: DEFAULT_COURSE_COLOR,
            meetings: [emptyMeeting()],
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}
