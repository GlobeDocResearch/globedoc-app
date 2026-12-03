import * as React from "react";
import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import type { TemplateEntry } from "./registry";

interface ClinicStaffInviteProps {
  clinicName?: string;
  roleLabel?: string;
  inviterName?: string;
  inviteUrl?: string;
}

const ClinicStaffInviteEmail = ({
  clinicName = "your clinic",
  roleLabel = "Staff",
  inviterName,
  inviteUrl = "https://ai.globedoc.com/clinic/signin",
}: ClinicStaffInviteProps) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>You have been invited to join {clinicName} on GlobeDoc</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={brand}>GlobeDoc Research Hub</Text>
        <Heading style={h1}>Join {clinicName} on GlobeDoc</Heading>
        <Text style={text}>
          {inviterName ? `${inviterName} has` : "A clinic administrator has"} invited you to join{" "}
          <strong>{clinicName}</strong> as <strong>{roleLabel}</strong>.
        </Text>
        <Text style={text}>
          Use the button below to create your account and connect to the clinic. This invitation link
          is valid for 7 days.
        </Text>
        <Section style={buttonWrap}>
          <Button style={button} href={inviteUrl}>
            Accept invitation
          </Button>
        </Section>
        <Text style={footer}>
          If you were not expecting this invitation, you can safely ignore this email.
        </Text>
      </Container>
    </Body>
  </Html>
);

export const template = {
  component: ClinicStaffInviteEmail,
  subject: (data) =>
    data["clinicName"]
      ? `Invitation to join ${String(data["clinicName"])} on GlobeDoc`
      : "Invitation to join a clinic on GlobeDoc",
  displayName: "Clinic staff invitation",
  previewData: {
    clinicName: "Nordic Health Clinic",
    roleLabel: "Clinician",
    inviterName: "Dr Anna Lindqvist",
    inviteUrl: "https://ai.globedoc.com/clinic/invite?token=preview-token",
  },
} satisfies TemplateEntry;

const main = {
  backgroundColor: "#ffffff",
  fontFamily: "'IBM Plex Sans', Arial, sans-serif",
};
const container = {
  margin: "0 auto",
  maxWidth: "560px",
  padding: "28px 24px",
};
const brand = {
  fontSize: "13px",
  fontWeight: "600" as const,
  color: "#253F78",
  letterSpacing: "0.02em",
  margin: "0 0 12px",
};
const h1 = {
  fontSize: "22px",
  fontWeight: "600" as const,
  color: "#1F3A4D",
  margin: "0 0 16px",
};
const text = {
  fontSize: "14px",
  color: "#334155",
  lineHeight: "1.6",
  margin: "0 0 16px",
};
const buttonWrap = {
  margin: "24px 0",
};
const button = {
  backgroundColor: "#253F78",
  color: "#ffffff",
  fontSize: "14px",
  fontWeight: "600" as const,
  borderRadius: "9999px",
  padding: "12px 24px",
  textDecoration: "none",
};
const footer = {
  fontSize: "12px",
  color: "#64748b",
  margin: "28px 0 0",
};