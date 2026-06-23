'use client'

import { useState } from 'react'
import type { CourseWithSyllabus, SchoolOption } from '@/lib/data/courses'
import { DEFAULT_COURSE_COLOR } from '@/lib/types'
import s from './courses.module.css'
import CourseDialog, { NEW_SCHOOL } from './course-dialog'

export default function EditCourse({
  course,
  schools,
}: {
  course: CourseWithSyllabus
  schools: SchoolOption[]
}) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <button
        type="button"
        className={s.editBtn}
        onClick={() => setOpen(true)}
        aria-label={`Edit ${course.name}`}
      >
        Edit
      </button>

      {open && (
        <CourseDialog
          mode="edit"
          schools={schools}
          initial={{
            course_id: course.course_id,
            schoolId: course.school_id ?? NEW_SCHOOL,
            newSchool: '',
            name: course.name,
            startDate: course.start_date?.slice(0, 10) ?? '',
            endDate: course.end_date?.slice(0, 10) ?? '',
            color: course.hex_color || DEFAULT_COURSE_COLOR,
            meetings: course.meetings,
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}
