import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "@refinedev/react-hook-form";
import { useBack, type BaseRecord, type HttpError } from "@refinedev/core";
import * as z from "zod";

import { EditView, EditViewHeader } from "@/components/refine-ui/views/edit-view";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import type { Department } from "@/types";

const departmentEditSchema = z.object({
  code: z.string().min(2, "Department code must be at least 2 characters"),
  name: z.string().min(3, "Department name must be at least 3 characters"),
  description: z
    .string()
    .min(5, "Department description must be at least 5 characters"),
});

type DepartmentFormValues = z.infer<typeof departmentEditSchema>;

const DepartmentsEdit = () => {
  const back = useBack();

  const form = useForm<BaseRecord, HttpError, DepartmentFormValues>({
    resolver: zodResolver(departmentEditSchema),
    refineCoreProps: {
      resource: "departments",
      action: "edit",
    },
    defaultValues: {
      code: "",
      name: "",
      description: "",
    },
  });

  const {
    refineCore: { onFinish, query },
    handleSubmit,
    reset,
    formState: { isSubmitting },
    control,
  } = form;

  useEffect(() => {
    const raw = query?.data?.data as
      | (Department & { department?: Department })
      | undefined;
    const dept = raw?.department ?? raw;
    if (dept) {
      reset({
        code: dept.code ?? "",
        name: dept.name ?? "",
        description: dept.description ?? "",
      });
    }
  }, [query?.data?.data, reset]);

  const onSubmit = async (values: DepartmentFormValues) => {
    try {
      await onFinish(values);
    } catch (error) {
      console.error("Error updating department:", error);
    }
  };

  return (
    <EditView className="class-view">
      <EditViewHeader resource="departments" title="Edit Department" />

      <div className="my-4 flex items-center">
        <Card className="class-form-card">
          <CardHeader className="relative z-10">
            <CardTitle className="text-2xl pb-0 font-bold text-gradient-orange">
              Department details
            </CardTitle>
          </CardHeader>

          <Separator />

          <CardContent className="mt-7">
            {query?.isLoading ? (
              <p className="text-sm text-muted-foreground">Loading department...</p>
            ) : (
              <Form {...form}>
                <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
                  <FormField
                    control={control}
                    name="code"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          Department Code <span className="text-orange-600">*</span>
                        </FormLabel>
                        <FormControl>
                          <Input placeholder="CS" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          Department Name <span className="text-orange-600">*</span>
                        </FormLabel>
                        <FormControl>
                          <Input placeholder="Computer Science" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={control}
                    name="description"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          Description <span className="text-orange-600">*</span>
                        </FormLabel>
                        <FormControl>
                          <Textarea
                            placeholder="Describe the department focus..."
                            className="min-h-28"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="flex gap-3">
                    <Button type="submit" size="lg" disabled={isSubmitting}>
                      {isSubmitting ? "Saving..." : "Save Changes"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="lg"
                      onClick={() => back()}
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              </Form>
            )}
          </CardContent>
        </Card>
      </div>
    </EditView>
  );
};

export default DepartmentsEdit;
